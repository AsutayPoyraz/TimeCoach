// src/hooks/useGeminiLiveCoach.ts
// Gemini Live tarayıcı sesli bağlantı kancası (BYOK):
// - Kullanıcının /profil sayfasında kaydettiği kendi Gemini API anahtarı ile
//   gemini-live-token üzerinden doğrudan Gemini Live WebSocket (BidiGenerateContent) oturumu açar.
// - Gemma 4 sesli modu veya DB'de şifreli anahtar bulunan oturumlarda /ws/live köprüsünü kullanır.
// - 16 kHz mikrofon yakalama, 24 kHz boşluksuz (nextStartTime) ses çalma, barge-in kesintisi,
//   canlı konuşma dökümü ve araç (tool) durum senkronizasyonu içerir.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusSession, StudyBlock, UserProfile } from '../types/timecoach';
import {
  BYOK_MISSING_KEY_WARNING,
  fetchLiveVoiceToken,
  getClientByokCredentials,
} from '../lib/v2Service';
import {
  buildLiveCoachSystemInstruction,
  DEFAULT_LIVE_MODEL,
  DEFAULT_LIVE_VOICE,
  executeLiveToolAction,
  LIVE_TOOL_DECLARATIONS_JSON,
  sanitizeLiveModel,
  sanitizeVoiceName,
} from '../utils/liveCoachTools';
import {
  base64ToInt16Float32,
  computeRmsLevel,
  float32ToInt16Base64,
} from '../utils/pcmAudio';

const LIVE_MODEL_STORAGE_KEY = 'timecoach_live_model_v1';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0?: { transcript?: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking';

export interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  text: string;
  timestamp: string;
  streaming?: boolean;
}

export function finalizeLiveTranscriptTurn(prev: LiveTranscriptItem[]): LiveTranscriptItem[] {
  const last = prev[prev.length - 1];
  if (!last || !last.streaming) return prev;
  return [...prev.slice(0, -1), { ...last, streaming: false }];
}

export function appendLiveTranscriptItem(
  prev: LiveTranscriptItem[],
  params: {
    role: LiveTranscriptItem['role'];
    text: string;
    streaming?: boolean;
    id?: string;
    timestamp?: string;
  }
): LiveTranscriptItem[] {
  const clean = params.text.trim();
  if (!clean) return prev;
  const last = prev[prev.length - 1];
  if (
    Boolean(params.streaming) &&
    last &&
    last.role === params.role &&
    last.streaming === true &&
    params.role !== 'tool'
  ) {
    const merged = `${last.text} ${clean}`.replace(/\s+/g, ' ').trim();
    return [...prev.slice(0, -1), { ...last, text: merged, streaming: true }];
  }

  const closedPrev =
    last && last.streaming
      ? [...prev.slice(0, -1), { ...last, streaming: false }]
      : prev;

  return [
    ...closedPrev.slice(-39),
    {
      id: params.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: params.role,
      text: clean,
      timestamp: params.timestamp ?? new Date().toISOString(),
      streaming: Boolean(params.streaming),
    },
  ];
}

import type { LiveToolExecutionOutcome } from '../utils/liveCoachTools';
import type { GeneratedBlockDraft } from '../utils/planner';

export interface LiveStateSyncPayload {
  profile?: UserProfile;
  blocks?: StudyBlock[];
  summary?: string;
  focusBlock?: StudyBlock;
  addedDraft?: Omit<StudyBlock, 'blockId' | 'userId'>;
  deletedBlockIds?: number[];
  replacedRulePlan?: GeneratedBlockDraft[];
  opsMutation?: LiveToolExecutionOutcome['opsMutation'];
  sourceTransport?: 'direct' | 'bridge';
}

interface UseGeminiLiveCoachParams {
  isDemoMode: boolean;
  accessToken: string | null;
  demoGeminiApiKey: string | null;
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  onStateSync: (payload: LiveStateSyncPayload) => void;
}

interface DirectGeminiLiveMessage {
  setupComplete?: Record<string, unknown>;
  serverContent?: {
    modelTurn?: {
      parts?: Array<{
        text?: string;
        inlineData?: { data?: string; mimeType?: string };
      }>;
    };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    interrupted?: boolean;
    turnComplete?: boolean;
  };
  toolCall?: {
    functionCalls?: Array<{
      id?: string;
      name?: string;
      args?: Record<string, unknown>;
    }>;
  };
  error?: { message?: string };
}

export function useGeminiLiveCoach({
  isDemoMode,
  accessToken,
  demoGeminiApiKey,
  profile,
  blocks,
  sessions,
  onStateSync,
}: UseGeminiLiveCoachParams) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [voiceName, setVoiceName] = useState<string>(DEFAULT_LIVE_VOICE);
  const [liveModel, setLiveModelState] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(LIVE_MODEL_STORAGE_KEY);
      return sanitizeLiveModel(saved);
    } catch {
      return DEFAULT_LIVE_MODEL;
    }
  });
  const [activeModelUsed, setActiveModelUsed] = useState<string | null>(null);
  const [hasMicInSession, setHasMicInSession] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>([0.15, 0.15, 0.15, 0.15, 0.15, 0.15]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState<boolean | null>(false);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const transportModeRef = useRef<'direct' | 'bridge'>('bridge');
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const waveformRafRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const isMutedRef = useRef(false);
  const stateRef = useRef<LiveConnectionState>('idle');
  const speakingCooldownUntilRef = useRef(0);
  const recognitionPausedForSpeechRef = useRef(false);
  const recognitionResumeTimerRef = useRef<number | null>(null);
  const latestSnapshotRef = useRef({ profile, blocks, sessions });
  const onStateSyncRef = useRef(onStateSync);

  const setLiveModel = useCallback((modelId: string) => {
    const clean = sanitizeLiveModel(modelId);
    setLiveModelState(clean);
    try {
      window.localStorage.setItem(LIVE_MODEL_STORAGE_KEY, clean);
    } catch {
      // yoksay
    }
  }, []);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    stateRef.current = connectionState;
    const recognition = recognitionRef.current;
    if (!recognition) return;

    if (connectionState === 'speaking') {
      speakingCooldownUntilRef.current = Number.MAX_SAFE_INTEGER;
      if (recognitionResumeTimerRef.current !== null) {
        window.clearTimeout(recognitionResumeTimerRef.current);
        recognitionResumeTimerRef.current = null;
      }
      if (!recognitionPausedForSpeechRef.current) {
        recognitionPausedForSpeechRef.current = true;
        try {
          recognition.stop();
        } catch {
          // zaten durmuş olabilir
        }
      }
      return;
    }

    if (recognitionPausedForSpeechRef.current) {
      speakingCooldownUntilRef.current = Date.now() + 350;
      if (recognitionResumeTimerRef.current !== null) {
        window.clearTimeout(recognitionResumeTimerRef.current);
      }
      recognitionResumeTimerRef.current = window.setTimeout(() => {
        recognitionResumeTimerRef.current = null;
        if (
          recognitionRef.current === recognition &&
          recognitionPausedForSpeechRef.current &&
          stateRef.current !== 'speaking' &&
          stateRef.current !== 'idle' &&
          wsRef.current?.readyState === WebSocket.OPEN
        ) {
          recognitionPausedForSpeechRef.current = false;
          try {
            recognition.start();
          } catch {
            // zaten dinliyorsa yoksay
          }
        }
      }, 360);
    }
  }, [connectionState]);

  useEffect(() => {
    latestSnapshotRef.current = { profile, blocks, sessions };
  }, [profile, blocks, sessions]);

  useEffect(() => {
    onStateSyncRef.current = onStateSync;
  }, [onStateSync]);

  // BYOK durumunu kontrol et (merkezi GEMINI_API_KEY tutulmaz)
  useEffect(() => {
    let active = true;
    fetch('/api/live-coach/status')
      .then((r) => r.json())
      .then((d) => {
        if (active && typeof d.serverGeminiConfigured === 'boolean') {
          setServerGeminiConfigured(d.serverGeminiConfigured);
        }
      })
      .catch(() => {
        if (active) setServerGeminiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // node zaten bitmiş olabilir
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const cleanupAudioAndSocket = useCallback(() => {
    stopPlaybackQueue();

    if (recognitionResumeTimerRef.current !== null) {
      window.clearTimeout(recognitionResumeTimerRef.current);
      recognitionResumeTimerRef.current = null;
    }
    recognitionPausedForSpeechRef.current = false;
    speakingCooldownUntilRef.current = 0;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // yoksay
      }
      recognitionRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // yoksay
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // yoksay
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (waveformRafRef.current !== null) {
      window.cancelAnimationFrame(waveformRafRef.current);
      waveformRafRef.current = null;
    }
    outputAnalyserRef.current = null;
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        try {
          if (ws.readyState === WebSocket.OPEN && transportModeRef.current === 'bridge') {
            ws.send(JSON.stringify({ type: 'session:stop' }));
          }
          ws.close();
        } catch {
          // yoksay
        }
      }
    }

    transportModeRef.current = 'bridge';
    setMicLevel(0);
    setWaveformBars([0.15, 0.15, 0.15, 0.15, 0.15, 0.15]);
    setHasMicInSession(false);
    setActiveModelUsed(null);
    setConnectionState('idle');
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      cleanupAudioAndSocket();
    };
  }, [cleanupAudioAndSocket]);

  const appendTranscript = useCallback(
    (role: LiveTranscriptItem['role'], text: string, streaming = false) => {
      setTranscripts((prev) => appendLiveTranscriptItem(prev, { role, text, streaming }));
    },
    []
  );

  const finalizeStreamingTranscript = useCallback(() => {
    setTranscripts((prev) => finalizeLiveTranscriptTurn(prev));
  }, []);

  const playOutputAudioChunk = useCallback((base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const float32 = base64ToInt16Float32(base64Pcm);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (outputAnalyserRef.current) {
      source.connect(outputAnalyserRef.current);
    } else {
      source.connect(ctx.destination);
    }

    const startTime = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.add(source);
    setConnectionState('speaking');

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
        setConnectionState((prev) => (prev === 'speaking' ? 'listening' : prev));
      }
    };
  }, []);

  const resolveUserGeminiApiKey = useCallback((): string | null => {
    if (demoGeminiApiKey && demoGeminiApiKey.trim().length >= 6) {
      return demoGeminiApiKey.trim();
    }
    const stored = getClientByokCredentials();
    if (stored?.provider === 'gemini' && stored.apiKey.trim().length >= 6) {
      return stored.apiKey.trim();
    }
    return null;
  }, [demoGeminiApiKey]);

  const startLiveSession = useCallback(
    async (
      overrideVoice?: string,
      initialTextCommand?: string,
      overrideModel?: string
    ) => {
      setLiveError(null);
      cleanupAudioAndSocket();
      setConnectionState('connecting');

      const chosenModel = sanitizeLiveModel(overrideModel || liveModel);
      const chosenVoice = sanitizeVoiceName(overrideVoice || voiceName);
      const isGemmaVoice = chosenModel.startsWith('gemma-4-');
      const userGeminiKey = resolveUserGeminiApiKey();

      let liveTokenData: Awaited<ReturnType<typeof fetchLiveVoiceToken>> | null = null;
      try {
        liveTokenData = await fetchLiveVoiceToken(false, {
          model: chosenModel,
          voiceName: chosenVoice,
          userGeminiApiKey: userGeminiKey,
        });
      } catch (err) {
        setLiveError(
          err instanceof Error
            ? err.message
            : 'Canlı sesli koç bağlantısı başlatılamadı.'
        );
        setConnectionState('idle');
        return;
      }

      const hasUsableKey = Boolean(
        userGeminiKey ||
          liveTokenData?.userApiKeyConfigured ||
          liveTokenData?.directWsUrl
      );

      if (!hasUsableKey) {
        setLiveError(
          liveTokenData?.warning ||
            `${BYOK_MISSING_KEY_WARNING} (Canlı Sesli Koç için Google Gemini anahtarı gereklidir.)`
        );
        setConnectionState('idle');
        return;
      }

      let stream: MediaStream | null = null;
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              sampleRate: 16000,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          if (!isGemmaVoice) {
            setLiveError(
              'Mikrofon izni verilmedi. Gemini 4 Live sesli görüşme için mikrofon izni ver veya Canlı Ses modelini Gemma 4 seç.'
            );
            setConnectionState('idle');
            return;
          }
          stream = null;
        }
      } else if (!isGemmaVoice) {
        setLiveError(
          'Tarayıcın mikrofon erişimini desteklemiyor. Canlı Ses modeli olarak Gemma 4 seçip yazılı + sesli yanıt kullanabilirsin.'
        );
        setConnectionState('idle');
        return;
      }

      mediaStreamRef.current = stream;
      setHasMicInSession(Boolean(stream));

      try {
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        outputCtxRef.current = outputCtx;
        const analyser = outputCtx.createAnalyser();
        analyser.fftSize = 32;
        analyser.connect(outputCtx.destination);
        outputAnalyserRef.current = analyser;
        nextStartTimeRef.current = outputCtx.currentTime;

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const tickWaveform = () => {
          if (!outputAnalyserRef.current) return;
          outputAnalyserRef.current.getByteFrequencyData(freqData);
          if (activeSourcesRef.current.size > 0) {
            const bars = [0, 1, 2, 3, 4, 5].map((i) => {
              const raw = freqData[Math.min(freqData.length - 1, i * 2)] ?? 0;
              return Math.max(0.2, Math.min(1, raw / 180));
            });
            setWaveformBars(bars);
          }
          waveformRafRef.current = window.requestAnimationFrame(tickWaveform);
        };
        waveformRafRef.current = window.requestAnimationFrame(tickWaveform);

        const directWsBase =
          liveTokenData?.directWsBaseUrl ||
          'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
        const resolvedDirectWsUrl =
          !isGemmaVoice && userGeminiKey && liveTokenData?.mode === 'byok_direct'
            ? `${directWsBase}?key=${encodeURIComponent(userGeminiKey)}`
            : !isGemmaVoice && liveTokenData?.directWsUrl
              ? liveTokenData.directWsUrl
              : null;

        if (resolvedDirectWsUrl) {
          transportModeRef.current = 'direct';
          const ws = new WebSocket(resolvedDirectWsUrl);
          wsRef.current = ws;

          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                setup: {
                  model: `models/${chosenModel}`,
                  generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: {
                          voiceName: chosenVoice,
                        },
                      },
                    },
                  },
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  systemInstruction: {
                    parts: [{ text: buildLiveCoachSystemInstruction(latestSnapshotRef.current) }],
                  },
                  tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS_JSON }],
                },
              })
            );
          };

          ws.onmessage = async (event) => {
            try {
              const rawPayload =
                event.data instanceof Blob ? await event.data.text() : String(event.data);
              const msg = JSON.parse(rawPayload) as DirectGeminiLiveMessage;

              if (msg.error?.message) {
                setLiveError(msg.error.message);
                cleanupAudioAndSocket();
                return;
              }

              if (msg.setupComplete) {
                setActiveModelUsed(chosenModel);
                setConnectionState('listening');
                if (initialTextCommand && ws.readyState === WebSocket.OPEN) {
                  appendTranscript('user', initialTextCommand);
                  ws.send(
                    JSON.stringify({
                      clientContent: {
                        turns: [{ role: 'user', parts: [{ text: initialTextCommand }] }],
                        turnComplete: true,
                      },
                    })
                  );
                }
                return;
              }

              const content = msg.serverContent;
              if (content?.inputTranscription?.text) {
                appendTranscript('user', content.inputTranscription.text, true);
              }
              if (content?.outputTranscription?.text) {
                appendTranscript('assistant', content.outputTranscription.text, true);
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  playOutputAudioChunk(part.inlineData.data);
                }
              }
              if (content?.turnComplete || content?.interrupted) {
                finalizeStreamingTranscript();
              }
              if (content?.interrupted) {
                stopPlaybackQueue();
                setConnectionState('listening');
              }

              const calls = msg.toolCall?.functionCalls ?? [];
              if (calls.length > 0) {
                const functionResponses: Array<{
                  id?: string;
                  name?: string;
                  response: Record<string, unknown>;
                }> = [];
                for (const call of calls) {
                  const toolName = call.name ?? 'unknown';
                  const outcome = executeLiveToolAction({
                    name: toolName,
                    args: (call.args ?? {}) as Record<string, unknown>,
                    snapshot: latestSnapshotRef.current,
                  });
                  latestSnapshotRef.current = {
                    ...latestSnapshotRef.current,
                    profile: outcome.nextProfile,
                    blocks: outcome.nextBlocks,
                  };
                  if (outcome.mutatedBlocks || outcome.mutatedProfile || outcome.focusBlock) {
                    if (outcome.summary) {
                      appendTranscript('tool', outcome.summary);
                    }
                    onStateSyncRef.current({
                      profile: outcome.mutatedProfile ? outcome.nextProfile : undefined,
                      blocks: outcome.mutatedBlocks ? outcome.nextBlocks : undefined,
                      summary: outcome.summary,
                      focusBlock: outcome.focusBlock,
                      addedDraft: outcome.addedDraft,
                      deletedBlockIds: outcome.deletedBlockIds,
                      replacedRulePlan: outcome.replacedRulePlan,
                      opsMutation: outcome.opsMutation,
                      sourceTransport: 'direct',
                    });
                  }
                  functionResponses.push({
                    id: call.id,
                    name: toolName,
                    response: outcome.toolResponse,
                  });
                }
                if (ws.readyState === WebSocket.OPEN && functionResponses.length > 0) {
                  ws.send(
                    JSON.stringify({
                      toolResponse: { functionResponses },
                    })
                  );
                }
              }
            } catch {
              // yoksay
            }
          };

          ws.onerror = () => {
            setLiveError(
              'Gemini Live doğrudan WebSocket bağlantısı kurulamadı. API anahtarınızı ve model erişiminizi kontrol edin.'
            );
            cleanupAudioAndSocket();
          };

          ws.onclose = () => {
            if (stateRef.current !== 'idle') {
              cleanupAudioAndSocket();
            }
          };
        } else {
          transportModeRef.current = 'bridge';
          const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const liveTokenParam = liveTokenData?.token
            ? `&liveToken=${encodeURIComponent(liveTokenData.token)}`
            : '';
          const query =
            isDemoMode || !accessToken
              ? `demo=1${liveTokenParam}`
              : `token=${encodeURIComponent(accessToken)}${liveTokenParam}`;
          const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live?${query}`);
          wsRef.current = ws;

          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                type: 'session:start',
                liveModel: chosenModel,
                voiceName: chosenVoice,
                liveToken: liveTokenData?.token,
                userApiKey: userGeminiKey ?? undefined,
                demoApiKey: userGeminiKey ?? undefined,
                snapshot: latestSnapshotRef.current,
              })
            );
          };

          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data) as {
                type: string;
                data?: string;
                model?: string;
                role?: 'user' | 'assistant';
                text?: string;
                streaming?: boolean;
                status?: 'in_progress' | 'idle';
                message?: string;
                reason?: string;
                summary?: string;
                blocks?: StudyBlock[];
                profile?: UserProfile;
                focusBlock?: StudyBlock;
              };

              if (msg.type === 'live:ready') {
                setActiveModelUsed(msg.model || chosenModel);
                setConnectionState('listening');
                if (initialTextCommand && ws.readyState === WebSocket.OPEN) {
                  appendTranscript('user', initialTextCommand);
                  ws.send(JSON.stringify({ type: 'text', text: initialTextCommand }));
                }
                return;
              }

              if (msg.type === 'live:audio' && typeof msg.data === 'string') {
                playOutputAudioChunk(msg.data);
                return;
              }

              if (msg.type === 'live:transcript' && msg.text && msg.role) {
                appendTranscript(msg.role, msg.text, Boolean(msg.streaming));
                return;
              }

              if (msg.type === 'live:interrupted') {
                finalizeStreamingTranscript();
                stopPlaybackQueue();
                setConnectionState('listening');
                return;
              }

              if (msg.type === 'live:status') {
                if (msg.status === 'in_progress') {
                  setConnectionState((prev) => (prev === 'speaking' ? 'speaking' : 'thinking'));
                } else {
                  finalizeStreamingTranscript();
                  if (activeSourcesRef.current.size === 0) {
                    setConnectionState('listening');
                  }
                }
                return;
              }

              if (msg.type === 'live:state_sync') {
                if (msg.summary) {
                  appendTranscript('tool', msg.summary);
                }
                onStateSyncRef.current({
                  profile: msg.profile,
                  blocks: msg.blocks,
                  summary: msg.summary,
                  focusBlock: msg.focusBlock,
                  sourceTransport: 'bridge',
                });
                return;
              }

              if (msg.type === 'live:error') {
                setLiveError(msg.message || 'Canlı sesli koç bağlantısında bir hata oluştu.');
                cleanupAudioAndSocket();
                return;
              }

              if (msg.type === 'live:closed') {
                cleanupAudioAndSocket();
              }
            } catch {
              // yoksay
            }
          };

          ws.onerror = () => {
            setLiveError('Canlı sesli koç WebSocket bağlantısı kurulamadı.');
            cleanupAudioAndSocket();
          };

          ws.onclose = () => {
            if (stateRef.current !== 'idle') {
              cleanupAudioAndSocket();
            }
          };
        }

        if (stream) {
          const inputCtx = new AudioContext({ sampleRate: 16000 });
          inputCtxRef.current = inputCtx;

          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          sourceNodeRef.current = source;
          processorRef.current = processor;

          processor.onaudioprocess = (audioEvent) => {
            const channelData = audioEvent.inputBuffer.getChannelData(0);
            if (isMutedRef.current) {
              setMicLevel(0);
              return;
            }
            setMicLevel(computeRmsLevel(channelData));
            if (
              !isGemmaVoice &&
              wsRef.current?.readyState === WebSocket.OPEN &&
              stateRef.current !== 'connecting'
            ) {
              const base64 = float32ToInt16Base64(channelData);
              if (transportModeRef.current === 'direct') {
                wsRef.current.send(
                  JSON.stringify({
                    realtimeInput: {
                      mediaChunks: [
                        {
                          mimeType: 'audio/pcm;rate=16000',
                          data: base64,
                        },
                      ],
                    },
                  })
                );
              } else {
                wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
              }
            }
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);

          if (isGemmaVoice) {
            const win = window as unknown as {
              SpeechRecognition?: SpeechRecognitionCtor;
              webkitSpeechRecognition?: SpeechRecognitionCtor;
            };
            const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
            if (SpeechRec) {
              try {
                const recognition = new SpeechRec();
                recognition.lang = 'tr-TR';
                recognition.continuous = true;
                recognition.interimResults = false;
                recognition.onresult = (event) => {
                  if (
                    isMutedRef.current ||
                    stateRef.current === 'speaking' ||
                    Date.now() < speakingCooldownUntilRef.current
                  ) {
                    return;
                  }
                  for (let i = event.resultIndex; i < event.results.length; i += 1) {
                    const res = event.results[i];
                    if (res?.isFinal) {
                      const spoken = res[0]?.transcript?.trim();
                      if (spoken && wsRef.current?.readyState === WebSocket.OPEN) {
                        appendTranscript('user', spoken);
                        wsRef.current.send(JSON.stringify({ type: 'text', text: spoken }));
                      }
                    }
                  }
                };
                recognition.onerror = () => {
                  // tarayıcı konuşma tanıma geçici hatası metin girişini engellemez
                };
                recognition.onend = () => {
                  if (
                    recognitionRef.current === recognition &&
                    !recognitionPausedForSpeechRef.current &&
                    stateRef.current !== 'speaking' &&
                    wsRef.current?.readyState === WebSocket.OPEN
                  ) {
                    try {
                      recognition.start();
                    } catch {
                      // yeniden başlatılamazsa yoksay
                    }
                  }
                };
                recognitionRef.current = recognition;
                recognition.start();
              } catch {
                // SpeechRecognition yoksa yazılı girdi + TTS ses çıkışı devam eder
              }
            }
          }
        }
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Ses motoru başlatılamadı.');
        cleanupAudioAndSocket();
      }
    },
    [
      accessToken,
      appendTranscript,
      cleanupAudioAndSocket,
      finalizeStreamingTranscript,
      isDemoMode,
      liveModel,
      playOutputAudioChunk,
      resolveUserGeminiApiKey,
      stopPlaybackQueue,
      voiceName,
    ]
  );

  const recordExternalTranscriptExchange = useCallback(
    (userText: string, assistantText: string, toolSummary?: string) => {
      setLiveError(null);
      const cleanUser = userText.trim();
      const cleanAssistant = assistantText.trim();
      setTranscripts((prev) => {
        const next = [...prev];
        if (cleanUser) {
          next.push({
            id: `${Date.now()}-u-${Math.random().toString(36).slice(2, 6)}`,
            role: 'user',
            text: cleanUser,
            timestamp: new Date().toISOString(),
          });
        }
        if (toolSummary && toolSummary.trim()) {
          next.push({
            id: `${Date.now()}-t-${Math.random().toString(36).slice(2, 6)}`,
            role: 'tool',
            text: toolSummary.trim(),
            timestamp: new Date().toISOString(),
          });
        }
        if (cleanAssistant) {
          next.push({
            id: `${Date.now()}-a-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: cleanAssistant,
            timestamp: new Date().toISOString(),
          });
        }
        return next.slice(-40);
      });
    },
    []
  );

  const sendLiveTextPrompt = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      if (wsRef.current?.readyState === WebSocket.OPEN && stateRef.current !== 'idle') {
        appendTranscript('user', clean);
        if (transportModeRef.current === 'direct') {
          wsRef.current.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text: clean }] }],
                turnComplete: true,
              },
            })
          );
        } else {
          wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
        }
      }
    },
    [appendTranscript]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setLiveError(null);
  }, []);

  // Oturum açıkken program/profil UI'dan değişirse Canlı Koç bağlamını tazele
  useEffect(() => {
    if (
      wsRef.current?.readyState === WebSocket.OPEN &&
      connectionState !== 'idle' &&
      connectionState !== 'connecting' &&
      transportModeRef.current === 'bridge'
    ) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context:sync',
          snapshot: { profile, blocks, sessions },
        })
      );
    }
  }, [blocks, connectionState, profile, sessions]);

  return {
    connectionState,
    isConnected: connectionState !== 'idle',
    liveModel,
    setLiveModel,
    activeModelUsed,
    hasMicInSession,
    voiceName,
    setVoiceName,
    isMuted,
    toggleMute,
    micLevel,
    waveformBars,
    liveError,
    clearLiveError: () => setLiveError(null),
    serverGeminiConfigured,
    transcripts,
    clearTranscripts,
    startLiveSession,
    stopLiveSession: cleanupAudioAndSocket,
    sendLiveTextPrompt,
    recordExternalTranscriptExchange,
  };
}
