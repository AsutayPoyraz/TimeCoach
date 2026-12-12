// src/components/FocusModeView.tsx
// Tarayıcı Tabanlı Odak Modu + A3 (Veli Onayıyla Oturumu Kapatma) +
// C1 (Odak modunda canlı AI Koç: Metin, Kamera, PDF, Sesli STT/TTS) +
// D2 (Akıllı Mola kilidi) + D3 (Odak sesleri: Yağmur, Kafe, Sınav Ortamı).

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ApiConnectionInfo,
  FocusApprovalRequest,
  FocusSession,
  FocusSoundType,
  MiniQuizResult,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  StudyBlock,
  ThemeMode,
  UserProfile,
} from '../types/timecoach';
import {
  calculateSessionOutcome,
  formatTimerClock,
  matchesDistractionSite,
} from '../utils/focus';
import { createResetFocusTimerSnapshot } from '../utils/phase3Features';
import { readTodayWellnessCheckin } from '../utils/phase4Features';
import { focusSoundEngine } from '../utils/focusAudio';
import { formatTimeWithSeconds24h } from '../utils/timeFormat';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { useFocusLockdownBridge } from '../hooks/useFocusLockdownBridge';
import { MicroStartDrawer } from './MicroStartDrawer';
import { MiniQuizPanel } from './MiniQuizPanel';
import { ProofOfStudyQuizModal } from './ProofOfStudyQuizModal';
import { QuestionSolverCard } from './QuestionSolverCard';
import { SmartBreakOverlay } from './SmartBreakOverlay';
import { FocusXrayCard } from './FocusXrayCard';

interface FocusModeViewProps {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  blockedSites: string[];
  activeBlock: StudyBlock | null;
  hasLinkedParent: boolean;
  requireParentFocusApproval?: boolean;
  pendingFocusApprovals: FocusApprovalRequest[];
  onSelectBlock: (block: StudyBlock) => void;
  onSessionSaved: (payload: {
    blockId: number;
    dersAdi?: string | null;
    hedefSureDk: number;
    gerceklesenSure: number;
    gerceklesenSaniye: number;
    molaVerilenDk?: number;
    engellenenUygulamaSayisi: number;
    kesintiNedeni: string | null;
    completed: boolean;
    requireParentApproval?: boolean;
  }) => Promise<{ status: 'saved' | 'awaiting_parent'; approvalRequest?: FocusApprovalRequest } | void>;
  onUpdateSound: (sound: FocusSoundType) => Promise<void>;
  onRunningChange: (running: boolean) => void;
  onAwardXp?: (deltaXp: number, reason: string) => void;
  activeAiConnection?: ApiConnectionInfo | null;
  lastModelUsed?: string | null;
  onAskQuestion?: (params: {
    question: string;
    subject: string;
    mediaMimeType?: string;
    mediaBase64?: string;
  }) => Promise<string>;
  onAddMistakeCard?: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    zorlukSeviyesi?: MistakeDifficulty;
    ipucu?: string | null;
    notMetni: string;
    gorselUrl?: string | null;
  }) => unknown;
  onExtractMistakeCard?: (params: {
    mediaMimeType?: string | null;
    mediaBase64?: string | null;
    hintText?: string;
    fileName?: string;
  }) => Promise<MistakeExtractionResult>;
  onGenerateMiniQuiz?: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  onOpenAiSettings?: () => void;
}

interface WarningEvent {
  id: number;
  time: string;
  reason: string;
}

const SOUND_OPTIONS: Array<{ id: FocusSoundType; label: string }> = [
  { id: 'sessiz', label: 'Sessiz' },
  { id: 'yagmur', label: 'Yağmur Sesi' },
  { id: 'kafe', label: 'Kafe Ortamı' },
  { id: 'sinav_ortami', label: 'Sınav Ortamı' },
];

export function FocusModeView({
  profile,
  blocks,
  sessions,
  blockedSites,
  activeBlock,
  hasLinkedParent,
  requireParentFocusApproval = false,
  pendingFocusApprovals,
  onSelectBlock,
  onSessionSaved,
  onUpdateSound,
  onRunningChange,
  onAwardXp,
  activeAiConnection,
  lastModelUsed,
  onAskQuestion,
  onAddMistakeCard,
  onExtractMistakeCard,
  onGenerateMiniQuiz,
  onOpenAiSettings,
}: FocusModeViewProps) {
  const { themeMode, setThemeMode } = useThemeA11y();
  const waitingBlocks = blocks.filter((b) => b.durum === 'bekliyor');
  const selectedBlock = activeBlock ?? waitingBlocks[0] ?? null;

  const targetSeconds = (selectedBlock?.sureDk ?? 50) * 60;
  const [remainingSeconds, setRemainingSeconds] = useState(targetSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [distractionCount, setDistractionCount] = useState(0);
  const [warnings, setWarnings] = useState<WarningEvent[]>([]);
  const [simulatedUrl, setSimulatedUrl] = useState('');
  const [showEarlyStopModal, setShowEarlyStopModal] = useState(false);
  const [earlyStopReason, setEarlyStopReason] = useState('Sosyal medya / bildirim dikkatimi dağıttı');
  const [isSaving, setIsSaving] = useState(false);

  // D3: Odak sesleri
  const [selectedSound, setSelectedSound] = useState<FocusSoundType>(
    profile.odakSesiTercihi ?? 'sessiz'
  );
  const [previewAudio, setPreviewAudio] = useState(false);

  // D2: Akıllı Mola & Madde 5: Konu Pekiştirme Mini Quizi & V2 özellikler
  const [showSmartBreak, setShowSmartBreak] = useState(false);
  const [breakSubjectName, setBreakSubjectName] = useState<string | undefined>(undefined);
  const [showMiniQuiz, setShowMiniQuiz] = useState(false);
  const [showMicroStart, setShowMicroStart] = useState(false);
  const [proofLockEnabled, setProofLockEnabled] = useState(true);
  const [showProofQuiz, setShowProofQuiz] = useState(false);
  const [proofBadgeNotice, setProofBadgeNotice] = useState<string | null>(null);
  const [isOledFullscreen, setIsOledFullscreen] = useState(false);
  const prevThemeBeforeOledRef = useRef<ThemeMode>(themeMode);
  const hasAutoCompletedRef = useRef(false);

  const needsParentApproval = hasLinkedParent && requireParentFocusApproval;

  const lockdownBridge = useFocusLockdownBridge({
    isRunning,
    sessionId: String(selectedBlock?.blockId ?? 'default'),
    blockedSites,
    onDistractionLogged: (ev) => {
      const timeStr = formatTimeWithSeconds24h(Date.now());
      setWarnings((prev) => [
        {
          id: Date.now() + Math.floor(Math.random() * 100),
          time: timeStr,
          reason:
            ev.source === 'extension'
              ? `Eklenti Koruması: ${ev.domain} (${ev.durationSec} sn)`
              : `Sekmeden uzaklaşıldı (${ev.durationSec} sn)`,
        },
        ...prev.slice(0, 4),
      ]);
    },
  });

  // Şeffaf tarayıcı sınırı bilgilendirmesi istendiğinde kapatılabilir ve geri açılabilir
  const [isBrowserNoticeDismissed, setIsBrowserNoticeDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('timecoach_focus_browser_limit_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleBrowserNotice = (dismissed: boolean) => {
    setIsBrowserNoticeDismissed(dismissed);
    if (typeof window !== 'undefined') {
      try {
        if (dismissed) {
          window.localStorage.setItem('timecoach_focus_browser_limit_dismissed_v1', '1');
        } else {
          window.localStorage.removeItem('timecoach_focus_browser_limit_dismissed_v1');
        }
      } catch {
        // localStorage erişilemiyorsa bellek içi durumu koru
      }
    }
  };

  const lastBlurTimestampRef = useRef<number>(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const pausedSecondsRef = useRef<number>(0);

  const waitingParentApproval = pendingFocusApprovals.find(
    (p) => p.durum === 'bekliyor'
  );

  const prevBlockIdRef = useRef<number | null>(selectedBlock?.blockId ?? null);
  const prevSureDkRef = useRef<number>(selectedBlock?.sureDk ?? 50);

  const collectTotalPausedMinutes = useCallback(() => {
    let totalSec = pausedSecondsRef.current;
    if (pauseStartedAtRef.current !== null) {
      totalSec += Math.max(0, Math.round((Date.now() - pauseStartedAtRef.current) / 1000));
    }
    return Math.max(0, Math.round(totalSec / 60));
  }, []);

  useEffect(() => {
    const nextId = selectedBlock?.blockId ?? null;
    const nextSureDk = selectedBlock?.sureDk ?? 50;
    if (prevBlockIdRef.current !== nextId) {
      prevBlockIdRef.current = nextId;
      prevSureDkRef.current = nextSureDk;
      hasAutoCompletedRef.current = false;
      pauseStartedAtRef.current = null;
      pausedSecondsRef.current = 0;
      setIsRunning(false);
      setRemainingSeconds(nextSureDk * 60);
      setDistractionCount(0);
      setWarnings([]);
      setShowEarlyStopModal(false);
    } else if (prevSureDkRef.current !== nextSureDk) {
      prevSureDkRef.current = nextSureDk;
      if (!isRunning) {
        hasAutoCompletedRef.current = false;
        setRemainingSeconds(nextSureDk * 60);
      }
    }
  }, [selectedBlock?.blockId, selectedBlock?.sureDk, isRunning]);

  useEffect(() => {
    onRunningChange(isRunning);
  }, [isRunning, onRunningChange]);

  // D3: Ses motorunu odak durumu veya önizleme seçimi ile senkronize et
  useEffect(() => {
    if ((isRunning || previewAudio) && selectedSound !== 'sessiz') {
      focusSoundEngine.start(selectedSound);
    } else {
      focusSoundEngine.stop();
    }
  }, [isRunning, previewAudio, selectedSound]);

  // Bileşen kapanırken ses motorunu temizle
  useEffect(() => {
    return () => {
      focusSoundEngine.stop();
    };
  }, []);

  // Geri sayım zamanlayıcısı
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  // Süre sıfırlandığında otomatik kaydet (veya Kanıtlı Odak Kilidi açıksa quiz iste)
  useEffect(() => {
    if (isRunning && remainingSeconds === 0 && selectedBlock && !hasAutoCompletedRef.current) {
      hasAutoCompletedRef.current = true;
      setIsRunning(false);
      if (proofLockEnabled) {
        setShowProofQuiz(true);
        return;
      }
      const completedSubject = selectedBlock.dersAdi;
      const outcome = calculateSessionOutcome({
        targetMinutes: selectedBlock.sureDk,
        elapsedSeconds: selectedBlock.sureDk * 60,
        distractionCount,
      });
      void onSessionSaved({
        blockId: selectedBlock.blockId,
        dersAdi: completedSubject,
        molaVerilenDk: collectTotalPausedMinutes(),
        ...outcome,
      }).then((res) => {
        if (!res || res.status === 'saved') {
          setBreakSubjectName(completedSubject);
          setShowSmartBreak(true);
        }
      });
    }
  }, [
    collectTotalPausedMinutes,
    distractionCount,
    isRunning,
    onSessionSaved,
    proofLockEnabled,
    remainingSeconds,
    selectedBlock,
  ]);

  // Gerçek tarayıcı sekme değişimi (visibilitychange) ve pencere odak kaybı (blur) dinleyicisi
  useEffect(() => {
    if (!isRunning) return;

    const recordWarning = (reason: string) => {
      const now = Date.now();
      if (now - lastBlurTimestampRef.current < 600) return;
      lastBlurTimestampRef.current = now;

      const timeStr = formatTimeWithSeconds24h(now);

      setDistractionCount((c) => c + 1);
      setWarnings((prev) => [{ id: now, time: timeStr, reason }, ...prev.slice(0, 4)]);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        recordWarning('Başka sekmeye veya uygulamaya geçildi (visibilitychange)');
      }
    };

    const handleWindowBlur = () => {
      recordWarning('Tarayıcı penceresi odak kaybetti');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isRunning]);

  useEffect(() => {
    if (!showEarlyStopModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setShowEarlyStopModal(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showEarlyStopModal, isSaving]);

  const elapsedSeconds = Math.max(0, targetSeconds - remainingSeconds);
  const progressPct =
    targetSeconds > 0 ? Math.min(100, Math.round((elapsedSeconds / targetSeconds) * 100)) : 0;

  const handleSoundSelect = (sound: FocusSoundType) => {
    setSelectedSound(sound);
    if (sound !== 'sessiz' && !isRunning) {
      setPreviewAudio(true);
    } else if (sound === 'sessiz') {
      setPreviewAudio(false);
    }
    void onUpdateSound(sound);
  };

  const handleCheckDistractionSite = (e: FormEvent) => {
    e.preventDefault();
    if (!simulatedUrl.trim()) return;
    const matched = matchesDistractionSite(simulatedUrl, blockedSites);
    const now = Date.now();
    const timeStr = formatTimeWithSeconds24h(now);

    if (matched) {
      setDistractionCount((c) => c + 1);
      setWarnings((prev) => [
        {
          id: now,
          time: timeStr,
          reason: `Dikkat dağıtıcı site uyarısı: ${matched} engellenenler listende!`,
        },
        ...prev.slice(0, 4),
      ]);
    } else {
      setWarnings((prev) => [
        {
          id: now,
          time: timeStr,
          reason: `${simulatedUrl.trim()} dikkat dağıtıcı listesinde değil — çalışmaya devam edebilirsin.`,
        },
        ...prev.slice(0, 4),
      ]);
    }
    setSimulatedUrl('');
  };

  const finalizeSessionAndBreak = async (bonusXp = 0) => {
    if (!selectedBlock || isSaving) return;
    const completedSubject = selectedBlock.dersAdi;
    setIsSaving(true);
    setIsRunning(false);
    try {
      if (bonusXp > 0) {
        onAwardXp?.(bonusXp, 'Kanıtlı Odak Kilidi');
        setProofBadgeNotice(`Kanıtlanmış Odak (+${bonusXp} XP) rozeti kazanıldı!`);
      }
      const outcome = calculateSessionOutcome({
        targetMinutes: selectedBlock.sureDk,
        elapsedSeconds: Math.max(60, elapsedSeconds),
        distractionCount,
      });
      const res = await onSessionSaved({
        blockId: selectedBlock.blockId,
        dersAdi: completedSubject,
        molaVerilenDk: collectTotalPausedMinutes(),
        ...outcome,
        completed: true,
        requireParentApproval: needsParentApproval,
      });
      if (!res || res.status === 'saved') {
        setBreakSubjectName(completedSubject);
        setShowSmartBreak(true);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCompleteNow = async () => {
    if (!selectedBlock || isSaving) return;
    if (proofLockEnabled) {
      setIsRunning(false);
      setShowProofQuiz(true);
      return;
    }
    await finalizeSessionAndBreak(0);
  };

  const handleToggleOledFullscreen = () => {
    if (!isOledFullscreen) {
      prevThemeBeforeOledRef.current = themeMode;
      setThemeMode('oled');
      setIsOledFullscreen(true);
      if (document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => undefined);
      }
    } else {
      setThemeMode(prevThemeBeforeOledRef.current === 'oled' ? 'dark' : prevThemeBeforeOledRef.current);
      setIsOledFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => undefined);
      }
    }
  };

  const handleResetTimer = () => {
    if (!selectedBlock || isRunning || isSaving) return;
    const snap = createResetFocusTimerSnapshot(selectedBlock.sureDk);
    hasAutoCompletedRef.current = false;
    pauseStartedAtRef.current = null;
    pausedSecondsRef.current = 0;
    setIsRunning(snap.isRunning);
    setRemainingSeconds(snap.remainingSeconds);
    setDistractionCount(snap.distractionCount);
    setWarnings(snap.warnings);
    setShowEarlyStopModal(false);
  };

  const handleFinishBreak = useCallback(() => {
    setShowSmartBreak(false);
    setBreakSubjectName(undefined);
  }, []);

  const handleConfirmEarlyStop = async () => {
    if (!selectedBlock || isSaving) return;
    setIsSaving(true);
    setIsRunning(false);
    try {
      const outcome = calculateSessionOutcome({
        targetMinutes: selectedBlock.sureDk,
        elapsedSeconds: Math.max(10, elapsedSeconds),
        distractionCount,
        earlyStopReason,
      });
      await onSessionSaved({
        blockId: selectedBlock.blockId,
        dersAdi: selectedBlock.dersAdi,
        molaVerilenDk: collectTotalPausedMinutes(),
        ...outcome,
        completed: false,
        requireParentApproval: needsParentApproval,
      });
      setShowEarlyStopModal(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
            Web Odak Asistanı
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Odak Modu
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleOledFullscreen}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isOledFullscreen
                ? 'border-emerald-500 bg-black text-emerald-400'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100'
            }`}
          >
            {isOledFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Tam Ekran OLED Açık
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Tam Ekran OLED
              </>
            )}
          </button>
          {isBrowserNoticeDismissed && (
            <button
              type="button"
              onClick={() => handleToggleBrowserNotice(false)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/25 dark:text-amber-200 dark:hover:bg-amber-950/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Tarayıcı Sınırı Bilgisini Göster
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setBreakSubjectName(selectedBlock?.dersAdi);
              setShowSmartBreak(true);
            }}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            Akıllı Mola Egzersizini Aç ({profile.molaSuresiDk} dk)
          </button>
          {onGenerateMiniQuiz && (
            <button
              type="button"
              onClick={() => setShowMiniQuiz(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Konu Pekiştirme Mini Quizi
            </button>
          )}
        </div>
      </div>

      {proofBadgeNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {proofBadgeNotice}
          </span>
          <button type="button" onClick={() => setProofBadgeNotice(null)} aria-label="Bildirimi kapat">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Şeffaf tarayıcı kısıtı bilgilendirmesi (kullanıcı istediği zaman kapatabilir) */}
      {!isBrowserNoticeDismissed && (
        <div
          role="note"
          className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold">Tarayıcı Sınırı Bilgilendirmesi:</strong> Web tarayıcılarında işletim sistemi düzeyinde tam uygulama/site kilidi yapılamaz. Bu mod, oturum aktifken sekme değiştirme ve pencere odak kaybını algılayarak nazik uyarılar üretir.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleToggleBrowserNotice(true)}
            aria-label="Tarayıcı Sınırı Bilgilendirmesi kutusunu kapat"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-amber-300/80 bg-white/70 text-amber-900 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* A3: Veli onayı bekleniyor bilgisi */}
      {waitingParentApproval && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-sky-950/25 dark:text-sky-100"
        >
          <Lock
            className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Veli Onayı Bekleniyor ({waitingParentApproval.dersAdi || 'Odak Oturumu'})
            </p>
            <p className="mt-0.5">
              Oturum kapatma isteğin bağlı velin ekranına canlı olarak iletildi. Velin onaylayana kadar odak oturumun kapanmaz; reddedilirse çalışmaya devam edebilirsin.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Sol: Odak sayacı + D3 Odak Sesleri */}
        <section className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#11161f]">
            <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
            <div className="p-6 sm:p-8">
            {selectedBlock ? (
              <>
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-5 dark:border-[#1f2633] sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Seçili Çalışma Bloğu
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {selectedBlock.dersAdi}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      {selectedBlock.konuNotu || 'Planlı odak oturumu'}
                    </p>
                  </div>

                  {waitingBlocks.length > 1 && (
                    <div>
                      <label htmlFor="focus-block-select" className="sr-only">
                        Çalışma bloğu seç
                      </label>
                      <select
                        id="focus-block-select"
                        value={selectedBlock.blockId}
                        disabled={isRunning}
                        onChange={(e) => {
                          const found = waitingBlocks.find(
                            (b) => b.blockId === Number(e.target.value)
                          );
                          if (found) onSelectBlock(found);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 disabled:opacity-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                      >
                        {waitingBlocks.map((b) => (
                          <option key={b.blockId} value={b.blockId}>
                            {b.dersAdi} ({b.sureDk} dk)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Sayaç ekranı */}
                <div className="py-8 text-center">
                  <p
                    data-testid="focus-timer-display"
                    className="font-mono-tabular text-6xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-7xl"
                  >
                    {formatTimerClock(remainingSeconds)}
                  </p>
                  <p className="mt-3 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                    Hedef: {selectedBlock.sureDk} dk · Geçen: {Math.floor(elapsedSeconds / 60)} dk{' '}
                    {elapsedSeconds % 60} sn · Uyarı: {distractionCount}
                  </p>

                  <div className="mx-auto mt-6 h-2 max-w-md overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
                    <div
                      className="h-full bg-sky-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Özellik 8: Kanıtlı Odak Kilidi (3 Soru) */}
                  <div className="mt-4 flex justify-center">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={proofLockEnabled}
                        onChange={(e) => setProofLockEnabled(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Kanıtlı Odak Kilidi (3 Soru · +50 XP)</span>
                    </label>
                  </div>
                </div>

                {/* D3: Arka Plan Odak Sesleri */}
                <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Volume2 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                      Odak Sesleri (Telifsiz Arka Plan)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedSound === 'sessiz'
                        ? 'Ses kapalı'
                        : isRunning || previewAudio
                        ? 'Çalıyor'
                        : 'Oturum başlayınca çalar'}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-4">
                    {SOUND_OPTIONS.map((opt) => {
                      const active = selectedSound === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSoundSelect(opt.id)}
                          className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                            active
                              ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-500'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Kontrol butonları */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setIsRunning((r) => {
                        const next = !r;
                        if (!next) {
                          pauseStartedAtRef.current = Date.now();
                        } else if (pauseStartedAtRef.current !== null) {
                          pausedSecondsRef.current += Math.max(
                            0,
                            Math.round((Date.now() - pauseStartedAtRef.current) / 1000)
                          );
                          pauseStartedAtRef.current = null;
                        }
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-800 px-6 py-3 text-sm font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[44px]"
                  >
                    {isRunning ? (
                      <>
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        Duraklat
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        {elapsedSeconds > 0 ? 'Devam Et' : 'Odaklanmayı Başlat'}
                      </>
                    )}
                  </button>

                  {!isRunning && elapsedSeconds === 0 && (
                    <button
                      type="button"
                      onClick={() => setShowMicroStart(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200 min-h-[44px]"
                    >
                      <Flame className="h-4 w-4" aria-hidden="true" />
                      2 Dk ile Başla
                    </button>
                  )}

                  {!isRunning && elapsedSeconds > 0 && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleResetTimer}
                      aria-label="Zamanlayıcıyı sıfırla"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:hover:bg-[#161c28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60 min-h-[44px]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Sıfırla
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleCompleteNow}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 active:bg-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:opacity-60 min-h-[44px]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {needsParentApproval ? 'Veli Onaylı Tamamla' : 'Oturumu Tamamla'}
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setShowEarlyStopModal(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:hover:bg-[#161c28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[44px]"
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    {needsParentApproval ? 'Oturumu Kapat (Veli Onayı)' : 'Erken Bitir'}
                  </button>
                </div>

                {showEarlyStopModal && (
                  <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                    <label
                      htmlFor="early-stop-reason"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {needsParentApproval
                        ? 'Veli Onayına Gönderilecek Kapatma Nedeni'
                        : 'Kesinti Nedeni (AI Koç bunu yargılamadan analiz eder)'}
                    </label>
                    <select
                      id="early-stop-reason"
                      value={earlyStopReason}
                      onChange={(e) => setEarlyStopReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    >
                      <option value="Sosyal medya / bildirim dikkatimi dağıttı">
                        Sosyal medya / bildirim dikkatimi dağıttı
                      </option>
                      <option value="Konu beklediğimden zor geldi, yoruldum">
                        Konu beklediğimden zor geldi, yoruldum
                      </option>
                      <option value="Evde / okulda acil bir iş çıktı">
                        Evde / okulda acil bir iş çıktı
                      </option>
                    </select>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setShowEarlyStopModal(false)}
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-300 disabled:opacity-60"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleConfirmEarlyStop}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60"
                      >
                        {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {needsParentApproval ? 'Veliden Onay İste' : 'Kesintiyi Kaydet'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Bekleyen çalışma bloğu kalmadı
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Programım sekmesinden yeni bir çalışma bloğu ekleyebilir veya haftalık program oluşturabilirsin.
                </p>
              </div>
            )}
            </div>
          </div>

          <QuestionSolverCard
            defaultSubject={selectedBlock?.dersAdi || 'Matematik'}
            activeAiConnection={activeAiConnection}
            lastModelUsed={lastModelUsed}
            onAskQuestion={onAskQuestion}
            onAddMistakeCard={onAddMistakeCard}
            onExtractMistakeCard={onExtractMistakeCard}
            onOpenSettings={onOpenAiSettings}
          />
        </section>

        {/* Sağ: Canlı Sekme Koruması, Dikkat Dağıtıcı Site Uyarısı ve Günlük */}
        <section className="space-y-6 lg:col-span-5">
          {/* Özellik 6: Canlı Sekme Koruması & Eklenti Köprüsü */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio
                  className={`h-4 w-4 ${
                    lockdownBridge.extensionConnected
                      ? 'text-emerald-500'
                      : isRunning
                      ? 'text-sky-500'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Canlı Sekme Koruması &amp; Eklenti Köprüsü
                </h2>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  lockdownBridge.extensionConnected
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'bg-slate-100 text-slate-700 dark:bg-[#1f2633] dark:text-slate-300'
                }`}
              >
                {lockdownBridge.extensionConnected ? 'Eklenti Bağlı' : 'Tarayıcı İzleme Aktif'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-mono-tabular">
                Bu Oturumda Sekme Dışı Süre: {lockdownBridge.awaySecondsTotal} sn
              </span>
              <button
                type="button"
                onClick={lockdownBridge.pingExtension}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200"
              >
                Köprüyü Doğrula
              </button>
            </div>
            {lockdownBridge.recentTelemetry.length > 0 && (
              <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-[#1f2633]">
                {lockdownBridge.recentTelemetry.slice(0, 3).map((ev) => (
                  <p
                    key={ev.id}
                    className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    <span>
                      {ev.domain} ({ev.source === 'extension' ? 'Eklenti' : 'Sekme API'})
                    </span>
                    <span className="font-mono-tabular">{ev.durationSec} sn</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Dikkat Dağıtıcı Site Kontrolü
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              İzlenen liste: {blockedSites.join(' · ')}
            </p>

            <form noValidate onSubmit={handleCheckDistractionSite} className="mt-4 flex flex-col sm:flex-row gap-2">
              <label htmlFor="distraction-url-input" className="sr-only">
                Site adresi test et
              </label>
              <input
                id="distraction-url-input"
                type="text"
                value={simulatedUrl}
                onChange={(e) => setSimulatedUrl(e.target.value)}
                placeholder="Örn: instagram.com veya youtube.com"
                className="w-full min-h-[40px] sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Kontrol Et
              </button>
            </form>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Canlı Uyarı Günlüğü ({warnings.length})
              </p>
              {warnings.length === 0 ? (
                <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-3 text-xs text-slate-500 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                  Henüz sekme ayrılışı veya dikkat dağıtıcı uyarısı tetiklenmedi.
                </p>
              ) : (
                <ul className="space-y-2">
                  {warnings.map((w) => (
                    <li
                      key={w.id}
                      className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-mono-tabular text-amber-800 dark:text-amber-300">
                          {w.time}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{w.reason}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Son Focus_Sessions geçmişi */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Son Odak Oturumları
            </h2>
            {sessions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Henüz kaydedilmiş odak oturumu bulunmuyor.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-[#1f2633]">
                {sessions.slice(0, 5).map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {s.gerceklesenSure} / {s.hedefSureDk} dk odak
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {s.kesintiNedeni ? s.kesintiNedeni : 'Kesintisiz tamamlandı'}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                      {s.engellenenUygulamaSayisi} uyarı
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <FocusXrayCard sessions={sessions} blocks={blocks} compact />
        </section>
      </div>

      <SmartBreakOverlay
        isOpen={showSmartBreak}
        durationMinutes={profile.molaSuresiDk || 10}
        subjectName={breakSubjectName ?? selectedBlock?.dersAdi}
        onFinishBreak={handleFinishBreak}
      />

      {onGenerateMiniQuiz && (
        <MiniQuizPanel
          isOpen={showMiniQuiz}
          dersAdi={selectedBlock?.dersAdi || 'Matematik'}
          konu={selectedBlock?.konuNotu || 'Aktif Konu Tekrarı'}
          notMetni={`${selectedBlock?.dersAdi || 'Matematik'} — ${
            selectedBlock?.konuNotu || 'Planlı odak oturumu sonrası hızlı geri çağırma'
          }`}
          hasActiveAiProvider={Boolean(activeAiConnection)}
          onGenerateMiniQuiz={onGenerateMiniQuiz}
          onClose={() => setShowMiniQuiz(false)}
        />
      )}

      {showMicroStart && selectedBlock && (
        <MicroStartDrawer
          block={selectedBlock}
          energyScore={readTodayWellnessCheckin()?.energyScore ?? 3}
          onClose={() => setShowMicroStart(false)}
          onLaunchFullFocus={(_blk, customMinutes) => {
            setShowMicroStart(false);
            if (customMinutes && customMinutes > 0) {
              setRemainingSeconds(customMinutes * 60);
            }
            setIsRunning(true);
          }}
        />
      )}

      <ProofOfStudyQuizModal
        isOpen={showProofQuiz}
        subject={selectedBlock?.dersAdi || 'Matematik'}
        topic={selectedBlock?.konuNotu}
        durationMin={Math.max(1, Math.round(elapsedSeconds / 60) || selectedBlock?.sureDk || 25)}
        onPassed={(xp) => {
          setShowProofQuiz(false);
          void finalizeSessionAndBreak(xp);
        }}
        onReturnToExtraStudy={() => {
          setShowProofQuiz(false);
          hasAutoCompletedRef.current = false;
          setRemainingSeconds((prev) => prev + 300);
          setIsRunning(true);
        }}
        onClose={() => setShowProofQuiz(false)}
      />
    </div>
  );
}
