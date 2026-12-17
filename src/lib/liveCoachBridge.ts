// src/lib/liveCoachBridge.ts
// Sunucu tarafı Canlı Sesli Koç WebSocket köprüsü (Gemma 4 + gemini-3.8-flash-lite-tts ve Gemini 4 Live).
// @google/genai >= 3.x SDK'sında v1beta üzerinden seçilen canlı ses modelini doğrudan çalıştırır.

import {
  Behavior,
  GoogleGenAI,
  InteractionStatus,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { getOrCreateUser, updateUserProfile } from '../db/users.ts';
import {
  applyGuideMutations,
  createSingleBlock,
  deleteStudyBlock,
  getActiveDecryptedApiConnection,
  getUserWorkspaceData,
  replacePendingRuleBlocks,
} from '../db/studyRepository.ts';
import { getSupabaseAdmin, verifySupabaseAccessToken } from './supabase-admin.ts';
import { checkAndIncrementDailyLimit } from './aiProviders.ts';
import { verifyLiveSessionToken } from './liveToken.ts';
import { DEFAULT_AVAILABILITY, createDemoState } from '../utils/demoSeed.ts';
import {
  buildGemmaVoiceSystemInstruction,
  buildLiveCoachSystemInstruction,
  executeLiveToolAction,
  parseGemmaVoiceResponse,
  sanitizeLiveModel,
  sanitizeVoiceName,
  type LiveCoachSnapshot,
} from '../utils/liveCoachTools.ts';
import { sanitizePublicErrorMessage } from '../utils/security.ts';
import type { FocusSession, StudyBlock, UserProfile } from '../types/timecoach.ts';

export function extractPcm24kFromWavBase64(wavBase64: string): string {
  const buf = Buffer.from(wavBase64, 'base64');
  if (buf.length > 44 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const dataMarker = buf.indexOf(Buffer.from('data'), 12);
    if (dataMarker !== -1 && dataMarker + 8 <= buf.length) {
      return buf.subarray(dataMarker + 8).toString('base64');
    }
    return buf.subarray(44).toString('base64');
  }
  return wavBase64;
}

// Canlı Sesli Koç BYOK modelinde çalışır; sunucuda merkezi GEMINI_API_KEY tutulmaz.
// Her oturum, kullanıcının /profil'de kaydettiği kendi Gemini API anahtarı ile v1beta üzerinden açılır.

const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'generate_weekly_plan',
    description:
      'Öğrencinin belirttiği müsait günler, başlangıç/bitiş saatleri, günlük hedef dakika, blok süresi ve derslere göre haftalık ders çalışma programını oluşturur veya yeniler.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        musaitGunler: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: '0=Pazartesi, 1=Salı, 2=Çarşamba, 3=Perşembe, 4=Cuma, 5=Cumartesi, 6=Pazar.',
        },
        baslangicSaati: {
          type: Type.STRING,
          description: 'HH:mm biçiminde başlangıç saati, örn. "18:30".',
        },
        bitisSaati: {
          type: Type.STRING,
          description: 'HH:mm biçiminde bitiş saati, örn. "22:00".',
        },
        gunlukHedefDk: {
          type: Type.INTEGER,
          description: 'Günlük toplam çalışma hedefi (30-480 dakika).',
        },
        oturumSuresiDk: {
          type: Type.INTEGER,
          description: 'Tek çalışma bloğu süresi (15-90 dakika).',
        },
        molaSuresiDk: {
          type: Type.INTEGER,
          description: 'Bloklar arası mola süresi (5-30 dakika).',
        },
        dersler: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dersAdi: { type: Type.STRING },
              haftalikSaatHedefi: { type: Type.INTEGER },
              oncelik: {
                type: Type.STRING,
                description: 'yuksek, orta veya normal',
              },
            },
            required: ['dersAdi', 'haftalikSaatHedefi'],
          },
        },
      },
    },
  },
  {
    name: 'modify_schedule',
    description:
      'Mevcut haftalık programda belirli bir günü hafifletir, bir dersin saatini değiştirir, blok sürelerini günceller veya tekil blok ekler.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        operations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: {
                type: Type.STRING,
                description:
                  'lighten_day | move_subject_time | add_block | update_subject_duration',
              },
              dayIndex: { type: Type.INTEGER },
              targetDurationDk: { type: Type.INTEGER },
              maxBlocks: { type: Type.INTEGER },
              dersAdi: { type: Type.STRING },
              hour: { type: Type.INTEGER },
              minute: { type: Type.INTEGER },
              dayOffsetFromToday: { type: Type.INTEGER },
              sureDk: { type: Type.INTEGER },
              konuNotu: { type: Type.STRING },
            },
            required: ['type'],
          },
        },
      },
      required: ['operations'],
    },
  },
  {
    name: 'add_study_block',
    description: 'Belirtilen gün ve saatte programa yeni bir ders çalışma bloğu ekler.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        dersAdi: { type: Type.STRING },
        konuNotu: { type: Type.STRING },
        dayIndex: {
          type: Type.INTEGER,
          description: '0=Pazartesi ... 6=Pazar (isteğe bağlı).',
        },
        dayOffsetFromToday: {
          type: Type.INTEGER,
          description: '0=bugün, 1=yarın ... (dayIndex verilmezse kullanılır).',
        },
        hour: { type: Type.INTEGER, description: '0-23 arası saat.' },
        minute: { type: Type.INTEGER, description: '0-59 arası dakika.' },
        sureDk: { type: Type.INTEGER, description: '15-120 dakika arası süre.' },
      },
      required: ['dersAdi'],
    },
  },
  {
    name: 'delete_study_block',
    description: 'Belirtilen blok kimliğine, derse veya güne uyan bekleyen çalışma bloklarını siler.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        blockId: { type: Type.INTEGER },
        dersAdi: { type: Type.STRING },
        dayIndex: { type: Type.INTEGER, description: '0=Pazartesi ... 6=Pazar.' },
      },
    },
  },
  {
    name: 'update_study_profile',
    description:
      'Öğrencinin hedef sınavını, sınıf düzeyini, günlük çalışma hedefini, oturum/mola süresini veya odak sesini günceller.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        adSoyad: { type: Type.STRING },
        sinifDuzeyi: { type: Type.STRING },
        hedefSinav: { type: Type.STRING },
        gunlukHedefDk: { type: Type.INTEGER },
        oturumSuresiDk: { type: Type.INTEGER },
        molaSuresiDk: { type: Type.INTEGER },
        odakSesiTercihi: {
          type: Type.STRING,
          description: 'sessiz, yagmur, kafe veya sinav_ortami',
        },
      },
    },
  },
  {
    name: 'get_current_schedule',
    description:
      'Öğrencinin mevcut çalışma bloklarını, haftalık ilerlemesini ve profil ayarlarını okur.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        dayIndex: {
          type: Type.INTEGER,
          description: 'Belirli bir günü görmek için 0-6 arası gün indeksi.',
        },
      },
    },
  },
  {
    name: 'start_focus_block',
    description:
      'Öğrenci hemen çalışmaya başlamak istediğinde seçilen ders için Odak Modunu başlatır.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        blockId: { type: Type.INTEGER },
        dersAdi: { type: Type.STRING },
        sureDk: { type: Type.INTEGER },
      },
    },
  },
];

function serializeDbBlock(row: {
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

function serializeDbSession(row: {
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

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

export function createLiveCoachWebSocketServer(): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    let liveSession: Session | null = null;
    let gemmaVoiceClient: GoogleGenAI | null = null;
    let gemmaVoiceModel: string | null = null;
    let gemmaVoiceName = 'Zephyr';
    let gemmaHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    let isClosed = false;
    let authUser: { id: number; uid: string; email: string } | null = null;
    let isDemo = false;

    const fallbackDemo = createDemoState(new Date(), 'ogrenci');
    let activeSnapshot: LiveCoachSnapshot = {
      profile: fallbackDemo.profile,
      blocks: fallbackDemo.blocks,
      sessions: fallbackDemo.sessions,
    };

    const url = new URL(req.url || '/ws/live', 'http://localhost');
    const token = url.searchParams.get('token')?.trim() || null;
    const liveToken = url.searchParams.get('liveToken')?.trim() || null;
    const demoFlag = url.searchParams.get('demo') === '1';

    try {
      if (token) {
        const verified = await verifySupabaseAccessToken(token);
        const user = await getOrCreateUser(verified.uid, verified.email);
        if (user.rol !== 'ogrenci') {
          sendJson(clientWs, {
            type: 'live:error',
            message: 'Canlı sesli AI Koç oturumu yalnızca öğrenci hesapları içindir.',
          });
          clientWs.close(1008, 'Forbidden');
          return;
        }
        authUser = { id: user.id, uid: user.uid, email: user.email };
        const workspace = await getUserWorkspaceData(user.id);
        activeSnapshot = {
          profile: {
            ...user,
            haftalikMusaitlik: user.haftalikMusaitlik ?? DEFAULT_AVAILABILITY,
          } as UserProfile,
          blocks: workspace.blocks.map(serializeDbBlock),
          sessions: workspace.sessions.map(serializeDbSession),
        };
      } else if (demoFlag) {
        const verifiedLiveToken = verifyLiveSessionToken(liveToken);
        if (!verifiedLiveToken || !verifiedLiveToken.scope.startsWith('demo:')) {
          sendJson(clientWs, {
            type: 'live:error',
            message: 'Canlı sesli koç oturum anahtarı eksik veya süresi dolmuş.',
          });
          clientWs.close(1008, 'Unauthorized');
          return;
        }
        isDemo = true;
      } else {
        sendJson(clientWs, {
          type: 'live:error',
          message: 'Canlı sesli koç için geçerli oturum veya imzalı oturum belirteci gereklidir.',
        });
        clientWs.close(1008, 'Unauthorized');
        return;
      }
    } catch {
      sendJson(clientWs, {
        type: 'live:error',
        message: 'Oturum doğrulanamadı.',
      });
      clientWs.close(1008, 'Unauthorized');
      return;
    }

    const closeAll = () => {
      if (isClosed) return;
      isClosed = true;
      gemmaVoiceClient = null;
      gemmaVoiceModel = null;
      gemmaHistory = [];
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // oturum zaten kapalı
        }
        liveSession = null;
      }
    };

    clientWs.on('close', closeAll);
    clientWs.on('error', closeAll);

    const persistAndBuildSync = async (
      toolName: string,
      outcome: ReturnType<typeof executeLiveToolAction>
    ) => {
      if (!authUser || isDemo) {
        activeSnapshot = {
          ...activeSnapshot,
          profile: outcome.nextProfile,
          blocks: outcome.nextBlocks,
        };
        return {
          blocks: outcome.nextBlocks,
          profile: outcome.nextProfile,
          focusBlock: outcome.focusBlock,
        };
      }

      if (outcome.mutatedProfile) {
        await updateUserProfile(authUser.uid, {
          adSoyad: outcome.nextProfile.adSoyad,
          sinifDuzeyi: outcome.nextProfile.sinifDuzeyi,
          hedefSinav: outcome.nextProfile.hedefSinav,
          gunlukHedefDk: outcome.nextProfile.gunlukHedefDk,
          oturumSuresiDk: outcome.nextProfile.oturumSuresiDk,
          molaSuresiDk: outcome.nextProfile.molaSuresiDk,
          odakSesiTercihi: outcome.nextProfile.odakSesiTercihi,
          haftalikMusaitlik: outcome.nextProfile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY,
        });
      }

      if (outcome.replacedRulePlan) {
        await replacePendingRuleBlocks(authUser.id, outcome.replacedRulePlan);
      } else if (outcome.opsMutation) {
        await applyGuideMutations({
          userId: authUser.id,
          updatedBlocks: outcome.opsMutation.updatedBlocks,
          modifiedBlockIds: outcome.opsMutation.modifiedBlockIds,
          deletedBlockIds: outcome.opsMutation.deletedBlockIds,
          createdDrafts: outcome.opsMutation.createdDrafts,
        });
      } else if (outcome.addedDraft) {
        const created = await createSingleBlock(authUser.id, {
          ...outcome.addedDraft,
          konuNotu: outcome.addedDraft.konuNotu ?? 'Sesli AI Koç ile eklendi',
          durum: 'bekliyor',
        });
        if (outcome.focusBlock) {
          outcome.focusBlock = serializeDbBlock(created);
        }
        const supaAdmin = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ? getSupabaseAdmin() : null;
        if (supaAdmin && authUser.uid) {
          await supaAdmin
            .from('study_blocks')
            .insert({
              student_id: authUser.uid,
              subject: outcome.addedDraft.dersAdi,
              topic: outcome.addedDraft.konuNotu ?? '',
              notes: outcome.addedDraft.konuNotu ?? 'Sesli AI Koç ile eklendi',
              start_at: outcome.addedDraft.baslangicZamani,
              duration_min: outcome.addedDraft.sureDk,
              status: 'pending',
            })
            .then(
              () => undefined,
              () => undefined
            );
        }
      } else if (outcome.deletedBlockIds && outcome.deletedBlockIds.length > 0) {
        for (const id of outcome.deletedBlockIds) {
          await deleteStudyBlock(authUser.id, id);
        }
      }

      const [freshUser, workspace] = await Promise.all([
        getOrCreateUser(authUser.uid, authUser.email),
        getUserWorkspaceData(authUser.id),
      ]);
      const freshProfile: UserProfile = {
        ...freshUser,
        haftalikMusaitlik: freshUser.haftalikMusaitlik ?? DEFAULT_AVAILABILITY,
      } as UserProfile;
      const freshBlocks = workspace.blocks.map(serializeDbBlock);
      const freshSessions = workspace.sessions.map(serializeDbSession);

      activeSnapshot = {
        profile: freshProfile,
        blocks: freshBlocks,
        sessions: freshSessions,
      };

      return {
        blocks: freshBlocks,
        profile: freshProfile,
        focusBlock: outcome.focusBlock,
        toolName,
      };
    };

    const runGemmaVoiceTurn = async (userText: string) => {
      if (!gemmaVoiceClient || !gemmaVoiceModel || isClosed) return;
      const clean = userText.trim();
      if (!clean) return;

      sendJson(clientWs, { type: 'live:status', status: 'in_progress' });
      try {
        const turns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
          ...gemmaHistory.slice(-10),
          { role: 'user' as const, parts: [{ text: clean }] },
        ];

        const response = await gemmaVoiceClient.models.generateContent({
          model: gemmaVoiceModel,
          contents: turns,
          config: {
            systemInstruction: buildGemmaVoiceSystemInstruction(activeSnapshot),
            maxOutputTokens: 1024,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
          },
        });

        if (isClosed) return;

        const rawText = response.text?.trim() || '';
        const parsed = parseGemmaVoiceResponse(rawText);

        for (const call of parsed.toolCalls) {
          try {
            const outcome = executeLiveToolAction({
              name: call.name,
              args: call.args,
              snapshot: activeSnapshot,
            });
            const synced = await persistAndBuildSync(call.name, outcome);
            if (outcome.mutatedBlocks || outcome.mutatedProfile || outcome.focusBlock) {
              sendJson(clientWs, {
                type: 'live:state_sync',
                toolName: call.name,
                summary: outcome.summary,
                blocks: outcome.mutatedBlocks ? synced.blocks : undefined,
                profile: outcome.mutatedProfile ? synced.profile : undefined,
                focusBlock: synced.focusBlock,
              });
            }
          } catch {
            // Araç çağrısı başarısız olsa bile sesli yanıtı sürdür
          }
        }

        gemmaHistory = [
          ...turns,
          { role: 'model' as const, parts: [{ text: parsed.reply }] },
        ].slice(-12);

        sendJson(clientWs, {
          type: 'live:transcript',
          role: 'assistant',
          text: parsed.reply,
        });

        try {
          const ttsRes = await gemmaVoiceClient.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [{ parts: [{ text: parsed.reply }] }],
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: gemmaVoiceName,
                  },
                },
              },
            },
          });
          const audioData = ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (audioData && !isClosed) {
            const pcmBase64 = extractPcm24kFromWavBase64(audioData);
            const pcmBuf = Buffer.from(pcmBase64, 'base64');
            const chunkSize = 16384;
            for (let offset = 0; offset < pcmBuf.length; offset += chunkSize) {
              sendJson(clientWs, {
                type: 'live:audio',
                data: pcmBuf.subarray(offset, offset + chunkSize).toString('base64'),
              });
            }
          }
        } catch {
          // TTS geçici hata verirse yazılı döküm korunur
        }
      } catch (err) {
        sendJson(clientWs, {
          type: 'live:error',
          message: sanitizePublicErrorMessage(
            err,
            `${gemmaVoiceModel} canlı ses yanıtı üretemedi.`
          ),
        });
      } finally {
        if (!isClosed) {
          sendJson(clientWs, { type: 'live:status', status: 'idle' });
        }
      }
    };

    const startGeminiLiveSession = async (params: {
      liveModel?: string;
      voiceName?: string;
      userApiKey?: string;
      demoApiKey?: string;
      snapshot?: Partial<LiveCoachSnapshot>;
    }) => {
      gemmaVoiceClient = null;
      gemmaVoiceModel = null;
      gemmaHistory = [];
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // yoksay
        }
        liveSession = null;
      }

      if (isDemo && params.snapshot) {
        if (params.snapshot.profile) {
          activeSnapshot.profile = params.snapshot.profile;
        }
        if (Array.isArray(params.snapshot.blocks)) {
          activeSnapshot.blocks = params.snapshot.blocks;
        }
        if (Array.isArray(params.snapshot.sessions)) {
          activeSnapshot.sessions = params.snapshot.sessions;
        }
      }

      const rateKey = authUser ? `live:user:${authUser.id}` : `live:demo:${req.socket.remoteAddress || 'local'}`;
      const rate = checkAndIncrementDailyLimit(rateKey);
      if (!rate.allowed) {
        sendJson(clientWs, {
          type: 'live:error',
          message: 'Günlük canlı sesli koç kullanım sınırına ulaşıldı.',
        });
        return;
      }

      let resolvedUserKey: string | null = null;
      const providedClientKey =
        typeof params.userApiKey === 'string' && params.userApiKey.trim().length > 10
          ? params.userApiKey.trim()
          : typeof params.demoApiKey === 'string' && params.demoApiKey.trim().length > 10
          ? params.demoApiKey.trim()
          : null;

      if (providedClientKey) {
        resolvedUserKey = providedClientKey;
      } else if (authUser) {
        try {
          const conn = await getActiveDecryptedApiConnection(authUser.id);
          if (
            conn?.saglayici === 'gemini' &&
            conn.apiKey !== '__MANAGED_SERVER_GEMINI__' &&
            conn.apiKey.trim().length > 10
          ) {
            resolvedUserKey = conn.apiKey.trim();
          }
        } catch {
          // kullanıcının anahtarı çözülemediyse yoksay ve aşağıda net uyarı ver
        }
      }

      if (!resolvedUserKey) {
        sendJson(clientWs, {
          type: 'live:error',
          code: 'NO_GEMINI_KEY',
          message:
            'Lütfen Profilim > AI Sağlayıcı bölümünden geçerli bir Google Gemini API anahtarı girin.',
        });
        return;
      }

      const clientToUse = new GoogleGenAI({
        apiKey: resolvedUserKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chosenVoice = sanitizeVoiceName(params.voiceName);
      const chosenLiveModel = sanitizeLiveModel(params.liveModel);

      if (chosenLiveModel.startsWith('gemma-4-')) {
        gemmaVoiceClient = clientToUse;
        gemmaVoiceModel = chosenLiveModel;
        gemmaVoiceName = chosenVoice;
        gemmaHistory = [];
        sendJson(clientWs, {
          type: 'live:ready',
          model: chosenLiveModel,
          voiceName: chosenVoice,
          mode: 'gemma_voice',
        });
        return;
      }

      const systemInstruction = buildLiveCoachSystemInstruction(activeSnapshot);

      try {
        const session = await clientToUse.live.connect({
          model: chosenLiveModel,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: chosenVoice,
                },
              },
            },
            tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS }],
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              sendJson(clientWs, {
                type: 'live:ready',
                model: chosenLiveModel,
                voiceName: chosenVoice,
                mode: 'gemini_live',
              });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'live:transcript',
                  role: 'user',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'live:transcript',
                  role: 'assistant',
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, {
                    type: 'live:audio',
                    data: part.inlineData.data,
                  });
                }
              }

              if (content?.interrupted) {
                sendJson(clientWs, { type: 'live:interrupted' });
              }

              if (content?.interactionStatus) {
                sendJson(clientWs, {
                  type: 'live:status',
                  status:
                    content.interactionStatus === InteractionStatus.IN_PROGRESS
                      ? 'in_progress'
                      : 'idle',
                });
              }

              const calls = message.toolCall?.functionCalls ?? [];
              if (calls.length > 0) {
                void (async () => {
                  const responses: Array<{
                    id?: string;
                    name?: string;
                    response: Record<string, unknown>;
                  }> = [];

                  for (const call of calls) {
                    const toolName = call.name ?? 'unknown';
                    const args = (call.args ?? {}) as Record<string, unknown>;
                    try {
                      const outcome = executeLiveToolAction({
                        name: toolName,
                        args,
                        snapshot: activeSnapshot,
                      });
                      const synced = await persistAndBuildSync(toolName, outcome);
                      if (
                        outcome.mutatedBlocks ||
                        outcome.mutatedProfile ||
                        outcome.focusBlock
                      ) {
                        sendJson(clientWs, {
                          type: 'live:state_sync',
                          toolName,
                          summary: outcome.summary,
                          blocks: outcome.mutatedBlocks ? synced.blocks : undefined,
                          profile: outcome.mutatedProfile ? synced.profile : undefined,
                          focusBlock: synced.focusBlock,
                        });
                      }
                      responses.push({
                        id: call.id,
                        name: toolName,
                        response: outcome.toolResponse,
                      });
                    } catch (toolErr) {
                      responses.push({
                        id: call.id,
                        name: toolName,
                        response: {
                          ok: false,
                          error:
                            toolErr instanceof Error
                              ? toolErr.message
                              : 'Araç yürütülürken hata oluştu.',
                        },
                      });
                    }
                  }

                  if (liveSession && !isClosed && responses.length > 0) {
                    try {
                      liveSession.sendToolResponse({
                        functionResponses: responses,
                      });
                    } catch {
                      // oturum tam bu sırada kapanmış olabilir
                    }
                  }
                })();
              }
            },
            onerror: (errEvent) => {
              const rawMsg = (errEvent as { message?: string })?.message;
              sendJson(clientWs, {
                type: 'live:error',
                message: sanitizePublicErrorMessage(
                  rawMsg,
                  'Gemini Live oturum bağlantısında bir hata oluştu.'
                ),
              });
            },
            onclose: (closeEvent) => {
              if (!isClosed) {
                sendJson(clientWs, {
                  type: 'live:closed',
                  reason:
                    (closeEvent as { reason?: string })?.reason ||
                    'Sesli oturum kapatıldı.',
                });
              }
            },
          },
        });

        if (isClosed) {
          session.close();
          return;
        }
        liveSession = session;
      } catch (err) {
        sendJson(clientWs, {
          type: 'live:error',
          message: sanitizePublicErrorMessage(
            err,
            'Gemini Live bağlantısı başlatılamadı.'
          ),
        });
      }
    };

    clientWs.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type: string;
          data?: string;
          text?: string;
          liveModel?: string;
          voiceName?: string;
          liveToken?: string;
          userApiKey?: string;
          demoApiKey?: string;
          snapshot?: Partial<LiveCoachSnapshot>;
        };

        if (msg.type === 'session:start') {
          if (isDemo && msg.liveToken) {
            const checked = verifyLiveSessionToken(msg.liveToken);
            if (!checked || !checked.scope.startsWith('demo:')) {
              sendJson(clientWs, {
                type: 'live:error',
                message: 'Canlı sesli koç oturum anahtarı geçersiz veya süresi dolmuş.',
              });
              clientWs.close(1008, 'Unauthorized');
              return;
            }
          }
          void startGeminiLiveSession({
            liveModel: msg.liveModel,
            voiceName: msg.voiceName,
            userApiKey: msg.userApiKey,
            demoApiKey: msg.demoApiKey,
            snapshot: msg.snapshot,
          });
          return;
        }

        if (msg.type === 'session:stop') {
          closeAll();
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string' && liveSession) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
          return;
        }

        if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          if (gemmaVoiceModel && gemmaVoiceClient) {
            void runGemmaVoiceTurn(msg.text.trim());
            return;
          }
          if (liveSession) {
            liveSession.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: msg.text.trim() }] }],
              turnComplete: true,
            });
          }
          return;
        }

        if (msg.type === 'context:sync' && msg.snapshot) {
          if (isDemo) {
            if (msg.snapshot.profile) activeSnapshot.profile = msg.snapshot.profile;
            if (Array.isArray(msg.snapshot.blocks)) activeSnapshot.blocks = msg.snapshot.blocks;
            if (Array.isArray(msg.snapshot.sessions)) activeSnapshot.sessions = msg.snapshot.sessions;
          }
          if (liveSession) {
            liveSession.sendContextUpdate({
              systemInstruction: buildLiveCoachSystemInstruction(activeSnapshot),
            });
          }
        }
      } catch {
        // geçersiz client frame yoksay
      }
    });

    sendJson(clientWs, { type: 'live:socket_open' });
  });

  return wss;
}
