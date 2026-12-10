// src/components/AiCoachPanel.tsx
// Gemini Live (Sesli AI Koç) + Birleşik Metin Sohbeti + 100 Hazır Soru + Son 7 Gün Analizi.

import { useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  Loader2,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Search,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  ApiConnectionInfo,
  CoachFeedback,
  CoachLog,
  FocusSession,
  GuideMessage,
  PresetMessage,
  StudyBlock,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import { AI_PROVIDER_CATALOG } from '../utils/aiCatalog';
import { LIVE_VOICE_OPTIONS } from '../utils/liveCoachTools';
import {
  checkStudyCommandGuardrail,
  evaluateLiveTextCommand,
} from '../utils/liveTextPlanner';
import { formatDateTime24h } from '../utils/timeFormat';
import { build30DayHeatmap } from '../utils/academicFeatures';
import { useGeminiLiveCoach } from '../hooks/useGeminiLiveCoach';

interface AiCoachPanelProps {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  analysis: WeeklyAnalysis;
  coachLogs: CoachLog[];
  presetMessages: PresetMessage[];
  guideMessages: GuideMessage[];
  defaultAvailability: WeeklyAvailability;
  activeAiConnection: ApiConnectionInfo | null;
  accessToken: string | null;
  demoGeminiApiKey: string | null;
  isBusy: boolean;
  isDemoMode: boolean;
  hasActiveAiProvider: boolean;
  onRespondCoach: (logId: number, feedback: CoachFeedback) => Promise<StudyBlock | null>;
  onSendChatMessage: (text: string) => Promise<void>;
  onLiveStateSync: (payload: {
    profile?: UserProfile;
    blocks?: StudyBlock[];
    summary?: string;
    focusBlock?: StudyBlock;
  }) => void;
  onStartFocus: (block: StudyBlock) => void;
  onResetDemo: () => void;
  onOpenSettings: () => void;
}

const TRIGGER_LABELS: Record<CoachLog['tetikleyiciDurum'], string> = {
  pasif_gun: 'Pasif Gün Desteği',
  basari: 'Ritim & Başarı Takdiri',
  dusuk_odak: 'Odak İyileştirme',
  program_optimizasyon: 'Program Optimizasyonu',
};

const PRESET_CATEGORIES: Array<{
  id: 'tumu' | PresetMessage['kategori'];
  label: string;
}> = [
  { id: 'tumu', label: 'Tümü' },
  { id: 'motivasyon', label: 'Motivasyon' },
  { id: 'program', label: 'Program' },
  { id: 'kaygi', label: 'Kaygı' },
  { id: 'odak', label: 'Odak' },
  { id: 'sinav_strateji', label: 'Sınav Stratejisi' },
];

const CHAT_STARTER_CHIPS = [
  'Salı günlerini biraz hafiflet',
  'Dün çalışamadım, bugün nasıl başlamalıyım?',
  'Türev çalışırken dikkatsizlik hatalarımı nasıl azaltırım?',
];

const LIVE_VOICE_STARTER_PROMPTS = [
  'Bana hafta içi 19:00-22:00 arası Matematik ve Fizik ağırlıklı yeni ders programı oluştur',
  'Salı gününü biraz hafiflet ve blok sürelerini 30 dakika yap',
  'Matematik için şimdi Odak Modunu başlat',
  'Bugün enerjim düşük, sence nasıl başlamalıyım?',
];

export function AiCoachPanel({
  profile,
  blocks,
  sessions,
  analysis,
  coachLogs,
  presetMessages,
  guideMessages,
  defaultAvailability,
  activeAiConnection,
  accessToken,
  demoGeminiApiKey,
  isBusy,
  isDemoMode,
  hasActiveAiProvider,
  onRespondCoach,
  onSendChatMessage,
  onLiveStateSync,
  onStartFocus,
  onResetDemo,
  onOpenSettings,
}: AiCoachPanelProps) {
  const [chatInput, setChatInput] = useState('');
  const [liveTextInput, setLiveTextInput] = useState('');
  const [liveGuardrailNotice, setLiveGuardrailNotice] = useState<string | null>(null);
  const [offlineGuideMessages, setOfflineGuideMessages] = useState<GuideMessage[]>([]);
  const [isSubmittingChat, setIsSubmittingChat] = useState(false);
  const [isRespondingLogId, setIsRespondingLogId] = useState<number | null>(null);
  const chatSubmitLockRef = useRef(false);
  const liveSubmitLockRef = useRef(false);

  const [activeCategory, setActiveCategory] = useState<'tumu' | PresetMessage['kategori']>('tumu');
  const [presetSearch, setPresetSearch] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<number>(
    presetMessages[0]?.mesajId ?? 1
  );

  const liveCoach = useGeminiLiveCoach({
    isDemoMode,
    accessToken,
    demoGeminiApiKey,
    profile,
    blocks,
    sessions,
    onStateSync: onLiveStateSync,
  });

  const maxMinutes = Math.max(
    60,
    ...analysis.dailyBreakdown.map((d) => d.focusedMinutes)
  );
  const heatmap = build30DayHeatmap(sessions, blocks);

  const normalizedQuery = presetSearch.trim().toLocaleLowerCase('tr-TR');
  const filteredPresets = presetMessages.filter((p) => {
    const matchesCategory = activeCategory === 'tumu' || p.kategori === activeCategory;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      p.baslik.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
      p.cevapMetni.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
      String(p.mesajId).includes(normalizedQuery)
    );
  });

  const activePreset =
    filteredPresets.find((p) => p.mesajId === selectedPresetId) ?? filteredPresets[0] ?? null;

  const combinedGuideMessages = [...guideMessages, ...offlineGuideMessages].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const handleAccept = async (logId: number) => {
    if (isRespondingLogId !== null) return;
    setIsRespondingLogId(logId);
    try {
      const created = await onRespondCoach(logId, 'kabul_etti');
      if (created) {
        onStartFocus(created);
      }
    } finally {
      setIsRespondingLogId(null);
    }
  };

  const handleDefer = async (logId: number) => {
    if (isRespondingLogId !== null) return;
    setIsRespondingLogId(logId);
    try {
      await onRespondCoach(logId, 'ertele');
    } finally {
      setIsRespondingLogId(null);
    }
  };

  const runOfflineChatPrompt = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const planRes = evaluateLiveTextCommand({
      text: clean,
      blocks,
      profile,
      presetMessages,
      defaultAvailability,
    });
    if (planRes.updatedBlocks || planRes.summary || planRes.focusBlock) {
      onLiveStateSync({
        blocks: planRes.updatedBlocks,
        summary: planRes.summary,
        focusBlock: planRes.focusBlock,
      });
    }
    const now = Date.now();
    setOfflineGuideMessages((prev) => [
      ...prev,
      {
        id: now,
        role: 'user',
        text: clean,
        timestamp: new Date(now).toISOString(),
      },
      {
        id: now + 1,
        role: 'assistant',
        text: planRes.reply,
        appliedSummary: planRes.summary,
        timestamp: new Date(now + 1).toISOString(),
      },
    ]);
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasActiveAiProvider || !chatInput.trim() || isBusy || chatSubmitLockRef.current) return;
    chatSubmitLockRef.current = true;
    setIsSubmittingChat(true);
    const text = chatInput.trim();
    setChatInput('');
    try {
      await onSendChatMessage(text);
    } finally {
      chatSubmitLockRef.current = false;
      setIsSubmittingChat(false);
    }
  };

  const executeLiveTextPrompt = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || liveSubmitLockRef.current) return;
    liveSubmitLockRef.current = true;
    setLiveGuardrailNotice(null);

    try {
      const guardrail = checkStudyCommandGuardrail(clean);
      if (guardrail) {
        setLiveGuardrailNotice(guardrail);
        liveCoach.recordExternalTranscriptExchange(clean, guardrail);
        return;
      }

      if (liveCoach.isConnected) {
        liveCoach.sendLiveTextPrompt(clean);
        return;
      }

      // Sesli oturum aktif değilken mikrofon izni istemeden yerel AI/kural planlayıcıya yönlendir
      const result = evaluateLiveTextCommand({
        text: clean,
        blocks,
        profile,
        presetMessages,
        defaultAvailability,
      });

      if (result.blocked) {
        setLiveGuardrailNotice(result.reply);
      }

      if (result.updatedBlocks || result.summary || result.focusBlock) {
        onLiveStateSync({
          blocks: result.updatedBlocks,
          summary: result.summary,
          focusBlock: result.focusBlock,
        });
      }

      liveCoach.recordExternalTranscriptExchange(
        clean,
        result.reply,
        result.summary
      );
    } finally {
      window.setTimeout(() => {
        liveSubmitLockRef.current = false;
      }, 150);
    }
  };

  const handleLiveTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!liveTextInput.trim()) return;
    const clean = liveTextInput.trim();
    setLiveTextInput('');
    executeLiveTextPrompt(clean);
  };

  const liveStatusLabel =
    liveCoach.connectionState === 'connecting'
      ? 'Gemini Live bağlanıyor...'
      : liveCoach.connectionState === 'thinking'
      ? 'Düşünüyor ve program aracını çalıştırıyor...'
      : liveCoach.connectionState === 'speaking'
      ? 'Gemini Live konuşuyor...'
      : liveCoach.connectionState === 'listening'
      ? liveCoach.isMuted
        ? 'Bağlı · Mikrofon sessize alındı'
        : 'Bağlı · Seni dinliyor'
      : 'Hazır · Sesli oturum açabilir veya mikrofon izni olmadan aşağıdan metin komutu gönderebilirsin';

  const hasAnyGeminiKey =
    liveCoach.serverGeminiConfigured === true ||
    activeAiConnection?.saglayici === 'gemini' ||
    Boolean(demoGeminiApiKey);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
            Son 7 Günlük Performans, Gemini Live Sesli Koç ve Hazır Rehberlik
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            AI Koç
          </h1>
        </div>
      </div>

      {/* Gemini Live: Gerçek Zamanlı Sesli Koç & Program Oluşturucu */}
      <section
        aria-label="Gemini Live Sesli AI Koç"
        className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-sky-500" />
        <div className="flex flex-col gap-4 border-b border-slate-200 px-4 sm:px-6 py-5 dark:border-[#1f2633] lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Gemini Live · Sesli AI Koç
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-300">
                <Radio className="h-3 w-3" aria-hidden="true" />
                gemini-2.5-flash-native-audio-preview-12-2025
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Sesli konuşarak sıfırdan haftalık ders programı oluştur, günleri hafiflet, blok ekle/sil, profil hedeflerini güncelle, odak modunu başlat veya sohbet et.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <label htmlFor="gemini-live-voice" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Ses:
              </label>
              <select
                id="gemini-live-voice"
                value={liveCoach.voiceName}
                disabled={liveCoach.isConnected}
                onChange={(e) => liveCoach.setVoiceName(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none disabled:opacity-60 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              >
                {LIVE_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.tone})
                  </option>
                ))}
              </select>
            </div>

            {liveCoach.isConnected ? (
              <>
                <button
                  type="button"
                  onClick={liveCoach.toggleMute}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    liveCoach.isMuted
                      ? 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 active:bg-amber-200 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-100 dark:hover:border-slate-500'
                  }`}
                >
                  {liveCoach.isMuted ? (
                    <>
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                      Mikrofon Kapalı
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      Mikrofonu Kapat
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={liveCoach.stopLiveSession}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-800 px-4 py-2 text-xs font-semibold text-white hover:bg-red-900 active:bg-red-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 min-h-[40px]"
                >
                  <PhoneOff className="h-4 w-4" aria-hidden="true" />
                  Görüşmeyi Bitir
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void liveCoach.startLiveSession()}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[40px]"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                Sesli Görüşmeyi Başlat
              </button>
            )}
          </div>
        </div>

        {/* Canlı Durum Çubuğu ve Ses Göstergesi */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/80 px-6 py-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <div className="flex items-center gap-3">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                liveCoach.connectionState === 'speaking'
                  ? 'bg-emerald-500 animate-pulse'
                  : liveCoach.connectionState === 'thinking'
                  ? 'bg-amber-500 animate-pulse'
                  : liveCoach.connectionState === 'listening'
                  ? 'bg-sky-500 animate-pulse'
                  : liveCoach.connectionState === 'connecting'
                  ? 'bg-sky-400 animate-pulse'
                  : 'bg-slate-400 dark:bg-slate-600'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {liveStatusLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <Volume2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <div className="flex items-end gap-0.5 h-4">
                {[0.2, 0.45, 0.7, 0.9, 0.55, 0.3].map((threshold, idx) => {
                  const active =
                    liveCoach.connectionState === 'speaking' ||
                    (liveCoach.isConnected && !liveCoach.isMuted && liveCoach.micLevel >= threshold * 0.65);
                  return (
                    <span
                      key={idx}
                      className={`w-1 rounded-full transition-all duration-100 ${
                        active
                          ? liveCoach.connectionState === 'speaking'
                            ? 'bg-emerald-500 h-4'
                            : 'bg-sky-500 h-3.5'
                          : 'bg-slate-300 dark:bg-[#252d3d] h-1.5'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {liveCoach.transcripts.length > 0 && (
              <button
                type="button"
                onClick={liveCoach.clearTranscripts}
                className="inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Temizle
              </button>
            )}
          </div>
        </div>

        {/* Uyarı / Hata veya API Anahtarı Bilgilendirmesi */}
        {liveCoach.liveError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-6 py-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
          >
            <span>{liveCoach.liveError}</span>
            <button
              type="button"
              onClick={liveCoach.clearLiveError}
              className="min-h-[40px] px-2 font-semibold underline underline-offset-2 shrink-0"
            >
              Kapat
            </button>
          </div>
        )}

        {liveGuardrailNotice && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-6 py-3 text-xs font-medium text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <span>{liveGuardrailNotice}</span>
            <button
              type="button"
              onClick={() => setLiveGuardrailNotice(null)}
              className="min-h-[40px] px-2 font-semibold underline underline-offset-2 shrink-0"
            >
              Kapat
            </button>
          </div>
        )}

        {liveCoach.serverGeminiConfigured === false && !hasAnyGeminiKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 sm:px-6 py-3 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
            <span>
              Sesli oturumu başlatabilmek için Profilim bölümünden geçerli bir Google Gemini API anahtarı bağlayabilirsin. Metin kutusu mikrofon izni olmadan da çalışır.
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 active:bg-slate-950 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Gemini Anahtarı Bağla
            </button>
          </div>
        )}

        {/* Canlı Konuşma Dökümü ve Sesli Komut Örnekleri */}
        <div className="max-h-72 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 space-y-3 dark:bg-[#07090d]">
          {liveCoach.transcripts.length === 0 ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Sesli görüşmeyi başlatabilir veya mikrofon izni gerekmeden aşağıdaki komutlardan birine tıklayıp doğrudan metin planlayıcıyla çalıştırabilirsin:
              </p>
              <div className="flex flex-wrap gap-2">
                {LIVE_VOICE_STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => executeLiveTextPrompt(prompt)}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            liveCoach.transcripts.map((item) => {
              if (item.role === 'tool') {
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.text}</span>
                  </div>
                );
              }
              return (
                <div
                  key={item.id}
                  className={`rounded-xl px-4 py-2.5 text-sm ${
                    item.role === 'user'
                      ? 'ml-4 sm:ml-8 bg-sky-800 text-white'
                      : 'mr-4 sm:mr-8 border border-slate-200 bg-white text-slate-900 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-100'
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80 mb-0.5">
                    {item.role === 'user' ? 'Sen' : 'Gemini Live'}
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">{item.text}</p>
                </div>
              );
            })
          )}
        </div>

        {/* Canlı Oturuma Yazılı İstek Gönderme (Mikrofon bağımsız metin desteği) */}
        <form
          noValidate
          onSubmit={handleLiveTextSubmit}
          className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <label htmlFor="gemini-live-text-input" className="sr-only">
            Gemini Live oturumuna yazılı komut veya mesaj gönder
          </label>
          <input
            id="gemini-live-text-input"
            type="text"
            value={liveTextInput}
            onChange={(e) => {
              setLiveTextInput(e.target.value);
              if (liveGuardrailNotice) setLiveGuardrailNotice(null);
            }}
            placeholder="Mikrofon izni gerekmeden komut yaz (örn: Perşembeye 45 dk Fizik ekle)..."
            className="w-full min-h-[40px] sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!liveTextInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 min-h-[40px] shrink-0"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {liveCoach.isConnected ? 'Canlı Gönder' : 'Başlat & Gönder'}
          </button>
        </form>
      </section>

      {/* C3: Birleşik AI Koç Yazılı Sohbet Ekranı */}
      <section
        aria-label="AI Koç Sohbeti"
        className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-sky-500" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-[#1f2633]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              AI Koç Yazılı Sohbeti (Program Düzenleme · Ders Sorusu · Motivasyon)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {activeAiConnection
                ? `Bağlı sağlayıcı: ${AI_PROVIDER_CATALOG[activeAiConnection.saglayici].name} · Model: ${activeAiConnection.seciliModel || AI_PROVIDER_CATALOG[activeAiConnection.saglayici].defaultModel}`
                : `Yazılı sohbet için ayarlardan bir AI anahtarı bağla; anahtarsız kullanım için aşağıdaki ${presetMessages.length} hazır soruyu seçebilirsin.`}
            </p>
          </div>

          {!hasActiveAiProvider && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 active:bg-slate-950 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 shrink-0"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Sağlayıcı Bağla
            </button>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 space-y-3 dark:bg-[#07090d]">
          {combinedGuideMessages.length === 0 ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {hasActiveAiProvider
                  ? 'AI Koç hem haftalık takvimini doğrudan düzenler hem ders/sınav stratejisi ve motivasyon sorularını yanıtlar. Bir örnek seç veya mesajını yaz:'
                  : 'API anahtarı olmadan da aşağıdaki hazır başlangıç sorularını hemen deneyebilir veya takvimini düzenleyebilirsin:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {CHAT_STARTER_CHIPS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isBusy || isSubmittingChat}
                    onClick={() => {
                      if (!hasActiveAiProvider) {
                        runOfflineChatPrompt(prompt);
                      } else {
                        void onSendChatMessage(prompt);
                      }
                    }}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-sky-400 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {combinedGuideMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'ml-4 sm:ml-8 bg-sky-800 text-white'
                      : 'mr-4 sm:mr-8 border border-slate-200 bg-white text-slate-900 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-100'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  {msg.appliedSummary && (
                    <p className="mt-2 border-t border-slate-100 pt-2 text-xs font-medium text-emerald-800 dark:border-[#1f2633] dark:text-emerald-300">
                      Takvim güncellendi: {msg.appliedSummary}
                    </p>
                  )}
                </div>
              ))}
              {!hasActiveAiProvider && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {CHAT_STARTER_CHIPS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => runOfflineChatPrompt(prompt)}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-sky-400"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <form
          noValidate
          onSubmit={handleChatSubmit}
          className="border-t border-slate-200 bg-white px-4 py-3 dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label htmlFor="ai-coach-chat-input" className="sr-only">
              AI Koça mesaj yaz
            </label>
            <input
              id="ai-coach-chat-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={isBusy || isSubmittingChat || !hasActiveAiProvider}
              placeholder={
                hasActiveAiProvider
                  ? 'Örn: Çarşambayı hafiflet veya fizik çalışırken nasıl odaklanırım?'
                  : 'Özel mesaj yazmak için API anahtarı gerekir'
              }
              className="w-full min-h-[40px] sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-500 dark:disabled:bg-[#0a0d12] dark:disabled:text-slate-400"
            />
            <button
              type="submit"
              disabled={isBusy || isSubmittingChat || !hasActiveAiProvider || !chatInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 min-h-[40px] shrink-0"
            >
              {isBusy || isSubmittingChat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isBusy || isSubmittingChat ? 'Gönderiliyor...' : 'Gönder'}
            </button>
          </div>
          {!hasActiveAiProvider && (
            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
              Özel mesaj yazmak için API anahtarı gerekir; yukarıdaki hazır örnek çiplerini veya aşağıdaki 100 hazır soruyu anahtar olmadan da kullanabilirsin.
            </p>
          )}
        </form>
      </section>

      {/* C2: API Gerektirmeyen 100 Hazır Soru / Cevap */}
      <section
        aria-label="API Gerektirmeyen 100 Hazır Soru ve Cevap"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Hızlı Destek: {presetMessages.length} Hazır Koçluk Sorusu (API Gerektirmez)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Hiçbir AI anahtarı bağlamadan da en sık sorulan {presetMessages.length} lise/sınav sorusuna ayrıntılı ve adım adım rehberlik alabilirsin.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              const count =
                cat.id === 'tumu'
                  ? presetMessages.length
                  : presetMessages.filter((p) => p.kategori === cat.id).length;
              return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id);
                      const first =
                        cat.id === 'tumu'
                          ? presetMessages[0]
                          : presetMessages.find((p) => p.kategori === cat.id);
                      if (first) setSelectedPresetId(first.mesajId);
                    }}
                    className={`min-h-[40px] rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                      active
                        ? 'bg-sky-800 text-white hover:bg-sky-900 dark:bg-[#102538] dark:text-sky-300 dark:ring-1 dark:ring-sky-400/60'
                        : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-[#2e384d]'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="preset-coach-search" className="sr-only">
            100 hazır koçluk sorusu içinde ara
          </label>
          <input
            id="preset-coach-search"
            type="text"
            value={presetSearch}
            onChange={(e) => setPresetSearch(e.target.value)}
            placeholder="Soru veya konu ara (ör. paragraf, deneme, erteleme, uyku, telefon)..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633] md:col-span-6">
            {filteredPresets.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
                Aramana uygun soru bulunamadı. Farklı bir anahtar kelime deneyebilirsin.
              </p>
            ) : (
              filteredPresets.map((item) => {
                const isSelected = activePreset?.mesajId === item.mesajId;
                return (
                  <button
                    key={item.mesajId}
                    type="button"
                    onClick={() => setSelectedPresetId(item.mesajId)}
                    className={`min-h-[40px] w-full px-4 py-3 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-sky-50 font-semibold text-sky-950 dark:bg-[#102538] dark:text-sky-300'
                        : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-[#07090d] dark:text-slate-300 dark:hover:bg-[#11161f]'
                    }`}
                  >
                    <span className="font-mono-tabular text-slate-400 dark:text-slate-500 mr-2">
                      #{item.mesajId}
                    </span>
                    {item.baslik}
                  </button>
                );
              })
            )}
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-5 dark:border-sky-500/30 dark:bg-sky-950/20 md:col-span-6 flex flex-col justify-between">
            {activePreset ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
                    Hazır Koç Yanıtı · #{activePreset.mesajId}
                  </p>
                  <span className="text-[11px] font-medium text-sky-900 dark:text-sky-300">
                    {PRESET_CATEGORIES.find((c) => c.id === activePreset.kategori)?.label}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {activePreset.baslik}
                </h3>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">
                  {activePreset.cevapMetni}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">Soldan bir soru seç.</p>
            )}
            <p className="mt-4 border-t border-sky-200/70 pt-3 text-[11px] text-slate-600 dark:border-sky-500/25 dark:text-slate-400">
              Anında çevrimdışı kullanılabilir · {filteredPresets.length} soru listeleniyor
            </p>
          </div>
        </div>
      </section>

      {/* 7 günlük çalışma grafiği + Kural Motoru Teşhisi */}
      <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1f2633] dark:bg-[#0d1017] md:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Son 7 Gün Odak Süresi
            </h2>
            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
              Toplam {analysis.totalFocusedMinutes} dk · %{analysis.completionRate} tamamlanma
            </span>
          </div>

          <div className="mt-6 grid grid-cols-7 items-end gap-3 h-40">
            {analysis.dailyBreakdown.map((day) => {
              const heightPct = Math.max(
                4,
                Math.round((day.focusedMinutes / maxMinutes) * 100)
              );
              const isEmpty = day.focusedMinutes === 0;
              return (
                <div key={day.dateKey} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {day.focusedMinutes}d
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        isEmpty ? 'bg-slate-200 dark:bg-[#1f2633]' : 'bg-sky-500'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{day.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1f2633] dark:bg-[#0d1017] md:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Kural Motoru Durum Tespiti
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-[#1f2633]">
                <dt className="text-slate-600 dark:text-slate-400">Dünkü Oturum Sayısı</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {analysis.yesterdaySessionsCount}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-[#1f2633]">
                <dt className="text-slate-600 dark:text-slate-400">Tetiklenen Koç Modu</dt>
                <dd className="font-semibold text-sky-800 dark:text-sky-300">
                  {TRIGGER_LABELS[analysis.trigger]}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-[#1f2633]">
                <dt className="text-slate-600 dark:text-slate-400">Önerilen Mikro Süre</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {analysis.recommendedDurationDk} dk (Normal: {profile.oturumSuresiDk} dk)
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Öncelikli Ders</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">
                  {analysis.recommendedSubject}
                </dd>
              </div>
            </dl>
          </div>

          {isDemoMode && (
            <button
              type="button"
              onClick={onResetDemo}
              className="mt-5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              Demo Verisini Sıfırla (Dün Pasif Gün Senaryosu)
            </button>
          )}
        </section>
      </div>

      {/* 30 Günlük Çalışma Ritmi Isı Haritası */}
      <section
        aria-label="30 Günlük Çalışma Ritmi Isı Haritası"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              30 Günlük Çalışma Ritmi Isı Haritası
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Son 30 gündeki günlük odaklanma yoğunluğun ve kesintisiz çalışma serin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-xs">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
              Aktif Gün: {heatmap.activeDaysCount}/30
            </span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
              Seri: {heatmap.currentStreakDays} gün
            </span>
            <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-200">
              Toplam: {heatmap.totalMinutes30d} dk
            </span>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-15">
          {heatmap.days.map((cell) => {
            const toneClass =
              cell.intensity === 4
                ? 'border-sky-900 bg-sky-800 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                : cell.intensity === 3
                ? 'border-sky-700 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-600/80 dark:text-white'
                : cell.intensity === 2
                ? 'border-sky-400 bg-sky-300 text-slate-950 dark:border-sky-700 dark:bg-sky-800/80 dark:text-sky-100'
                : cell.intensity === 1
                ? 'border-sky-200 bg-sky-100 text-slate-900 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-200'
                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-400';

            return (
              <div
                key={cell.dateKey}
                title={`${cell.label}: ${cell.minutes} dk`}
                aria-label={`${cell.label}: ${cell.minutes} dakika odak`}
                className={`flex flex-col items-center justify-center rounded-lg border px-1 py-2 text-center ${toneClass}`}
              >
                <span className="font-mono-tabular text-[10px] font-semibold leading-tight">
                  {cell.dateKey.slice(8, 10)}
                </span>
                <span className="font-mono-tabular text-[10px] leading-tight opacity-90">
                  {cell.minutes > 0 ? `${cell.minutes}d` : '—'}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span>Her kare 1 günü ve tamamlanan toplam odak dakikasını gösterir.</span>
          <div className="flex items-center gap-1.5">
            <span>Az</span>
            <span className="h-3 w-3 rounded border border-slate-200 bg-slate-50 dark:border-[#1f2633] dark:bg-[#11161f]" aria-hidden="true" />
            <span className="h-3 w-3 rounded border border-sky-200 bg-sky-100 dark:border-sky-900 dark:bg-sky-950/60" aria-hidden="true" />
            <span className="h-3 w-3 rounded border border-sky-400 bg-sky-300 dark:border-sky-700 dark:bg-sky-800/80" aria-hidden="true" />
            <span className="h-3 w-3 rounded border border-sky-700 bg-sky-600 dark:border-sky-500 dark:bg-sky-600/80" aria-hidden="true" />
            <span className="h-3 w-3 rounded border border-sky-900 bg-sky-800 dark:border-sky-400 dark:bg-sky-500" aria-hidden="true" />
            <span>Yoğun (120+ dk)</span>
          </div>
        </div>
      </section>

      {/* AI Koç Mesaj Geçmişi (Coach_Logs) */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Koçluk Bildirimleri ve Öneriler
        </h2>

        {coachLogs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Henüz kayıtlı koçluk önerisi bulunmuyor. Yukarıdaki Gemini Live sesli koç veya yazılı sohbet ile hemen program ve çalışma desteği alabilirsin.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {coachLogs.map((log) => (
              <article
                key={log.logId}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1f2633] dark:bg-[#0d1017]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-sky-800 dark:text-sky-300">
                    {TRIGGER_LABELS[log.tetikleyiciDurum]}
                  </span>
                  <span className="font-mono-tabular">
                    {formatDateTime24h(log.olusturulmaZamani)}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {log.uretilenMesaj}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-[#1f2633]">
                  <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    Önerilen hedef: {log.onerilenDers || analysis.recommendedSubject} ·{' '}
                    {log.onerilenSureDk ?? 25} dk
                  </span>

                  {log.kullaniciTepkisi === null ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isRespondingLogId === log.logId}
                        onClick={() => void handleAccept(log.logId)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60"
                      >
                        {isRespondingLogId === log.logId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {log.onerilenSureDk ?? 25} dk Bloğu Başlat
                      </button>
                      <button
                        type="button"
                        disabled={isRespondingLogId === log.logId}
                        onClick={() => void handleDefer(log.logId)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Ertele
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                      {log.kullaniciTepkisi === 'kabul_etti'
                        ? 'Kabul edildi · Programına eklendi'
                        : 'Daha sonraya ertelendi'}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
