// src/hooks/useGeminiLiveCoach.ts
// Gemini Live tarayıcı sesli bağlantı kancası:
// 16 kHz mikrofon yakalama, 24 kHz boşluksuz (nextStartTime) ses çalma, barge-in kesintisi,
// canlı konuşma dökümü ve araç (tool) durum senkronizasyonu.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusSession, StudyBlock, UserProfile } from '../types/timecoach';
import { DEFAULT_LIVE_VOICE } from '../utils/liveCoachTools';
import {
  base64ToInt16Float32,
  computeRmsLevel,
  float32ToInt16Base64,
} from '../utils/pcmAudio';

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
}

interface UseGeminiLiveCoachParams {
  isDemoMode: boolean;
  accessToken: string | null;
  demoGeminiApiKey: string | null;
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  onStateSync: (payload: {
    profile?: UserProfile;
    blocks?: StudyBlock[];
    summary?: string;
    focusBlock?: StudyBlock;
  }) => void;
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
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState<boolean | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const isMutedRef = useRef(false);
  const stateRef = useRef<LiveConnectionState>('idle');
  const latestSnapshotRef = useRef({ profile, blocks, sessions });
  const onStateSyncRef = useRef(onStateSync);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    stateRef.current = connectionState;
  }, [connectionState]);

  useEffect(() => {
    latestSnapshotRef.current = { profile, blocks, sessions };
  }, [profile, blocks, sessions]);

  useEffect(() => {
    onStateSyncRef.current = onStateSync;
  }, [onStateSync]);

  // Sunucu tarafında GEMINI_API_KEY tanımlı mı kontrol et (anahtar sızdırılmaz)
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
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'session:stop' }));
          }
          ws.close();
        } catch {
          // yoksay
        }
      }
    }

    setMicLevel(0);
    setConnectionState('idle');
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      cleanupAudioAndSocket();
    };
  }, [cleanupAudioAndSocket]);

  const appendTranscript = useCallback(
    (role: LiveTranscriptItem['role'], text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setTranscripts((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && role !== 'tool') {
          const merged = `${last.text} ${clean}`.replace(/\s+/g, ' ').trim();
          return [
            ...prev.slice(0, -1),
            { ...last, text: merged },
          ];
        }
        return [
          ...prev.slice(-39),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role,
            text: clean,
            timestamp: new Date().toISOString(),
          },
        ];
      });
    },
    []
  );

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
    source.connect(ctx.destination);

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

  const startLiveSession = useCallback(
    async (overrideVoice?: string, initialTextCommand?: string) => {
      setLiveError(null);
      cleanupAudioAndSocket();
      setConnectionState('connecting');

      if (!navigator.mediaDevices?.getUserMedia) {
        setLiveError('Tarayıcın mikrofon erişimini desteklemiyor.');
        setConnectionState('idle');
        return;
      }

      let stream: MediaStream;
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
        setLiveError('Mikrofon izni verilmedi. Sesli görüşme için tarayıcıdan mikrofon izni ver.');
        setConnectionState('idle');
        return;
      }

      mediaStreamRef.current = stream;

      try {
        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const query = isDemoMode || !accessToken
          ? 'demo=1'
          : `token=${encodeURIComponent(accessToken)}`;
        const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live?${query}`);
        wsRef.current = ws;

        const chosenVoice = overrideVoice || voiceName;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'session:start',
              voiceName: chosenVoice,
              demoApiKey: isDemoMode ? demoGeminiApiKey : undefined,
              snapshot: latestSnapshotRef.current,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as {
              type: string;
              data?: string;
              role?: 'user' | 'assistant';
              text?: string;
              status?: 'in_progress' | 'idle';
              message?: string;
              reason?: string;
              summary?: string;
              blocks?: StudyBlock[];
              profile?: UserProfile;
              focusBlock?: StudyBlock;
            };

            if (msg.type === 'live:ready') {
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
              appendTranscript(msg.role, msg.text);
              return;
            }

            if (msg.type === 'live:interrupted') {
              stopPlaybackQueue();
              setConnectionState('listening');
              return;
            }

            if (msg.type === 'live:status') {
              if (msg.status === 'in_progress') {
                setConnectionState((prev) => (prev === 'speaking' ? 'speaking' : 'thinking'));
              } else if (activeSourcesRef.current.size === 0) {
                setConnectionState('listening');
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
              });
              return;
            }

            if (msg.type === 'live:error') {
              setLiveError(msg.message || 'Gemini Live bağlantısında bir hata oluştu.');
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
          setLiveError('Gemini Live WebSocket bağlantısı kurulamadı.');
          cleanupAudioAndSocket();
        };

        ws.onclose = () => {
          if (stateRef.current !== 'idle') {
            cleanupAudioAndSocket();
          }
        };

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
          if (wsRef.current?.readyState === WebSocket.OPEN && stateRef.current !== 'connecting') {
            const base64 = float32ToInt16Base64(channelData);
            wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
          }
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Ses motoru başlatılamadı.');
        cleanupAudioAndSocket();
      }
    },
    [
      accessToken,
      appendTranscript,
      cleanupAudioAndSocket,
      demoGeminiApiKey,
      isDemoMode,
      playOutputAudioChunk,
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
        wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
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

  // Oturum açıkken program/profil UI'dan değişirse Gemini Live bağlamını tazele
  useEffect(() => {
    if (
      wsRef.current?.readyState === WebSocket.OPEN &&
      connectionState !== 'idle' &&
      connectionState !== 'connecting'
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
    voiceName,
    setVoiceName,
    isMuted,
    toggleMute,
    micLevel,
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
