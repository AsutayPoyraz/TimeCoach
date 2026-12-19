// src/components/FocusModeView.tsx
// Tarayıcı Tabanlı Odak Modu + A3 (Veli Onayıyla Oturumu Kapatma) +
// C1 (Odak modunda canlı AI Koç: Metin, Kamera, PDF, Sesli STT/TTS) +
// D2 (Akıllı Mola kilidi) + D3 (Odak sesleri: Yağmur, Kafe, Sınav Ortamı).

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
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
  StickyNote,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ApiConnectionInfo,
  FocusApprovalRequest,
  FocusReflectionRating,
  FocusSelfReflection,
  FocusSession,
  FocusSoundType,
  MiniQuizResult,
  MistakeCard,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  StudyBlock,
  ThemeMode,
  UserProfile,
} from '../types/timecoach';
import { buildPreFocusMistakeTip } from '../utils/coachingSuite2';
import {
  FOCUS_PREP_RITUAL_ITEMS,
  appendFocusRitualLog,
  computeRitualImpactStats,
  readFocusRitualLog,
} from '../utils/focusCoachingSuite3';
import { buildReflectionSummaryStats } from '../utils/roleEnhancements';
import { FocusMiniNotesDrawer } from './StudentPowerTools';
import {
  calculateSessionOutcome,
  canCompleteFocusSession,
  formatTimerClock,
  matchesDistractionSite,
} from '../utils/focus';
import { createResetFocusTimerSnapshot } from '../utils/phase3Features';
import { focusSoundEngine } from '../utils/focusAudio';
import {
  PARENT_APPROVAL_TIMEOUT_MS,
  formatApprovalCountdown,
  getApprovalTimeoutRemainingMs,
} from '../utils/parentSync';
import { formatTimeWithSeconds24h } from '../utils/timeFormat';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { useFocusLockdownBridge } from '../hooks/useFocusLockdownBridge';
import { MicroStartDrawer } from './MicroStartDrawer';
import { MiniQuizPanel } from './MiniQuizPanel';
import { ProofOfStudyQuizModal } from './ProofOfStudyQuizModal';
import { QuestionSolverCard } from './QuestionSolverCard';
import { SmartBreakOverlay } from './SmartBreakOverlay';
import { FocusXrayCard } from './FocusXrayCard';
import { ExamAnxietyBrakeCard } from './StudentPack8Tools';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
} from './GlassMotionControls';

interface FocusModeViewProps {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  blockedSites: string[];
  activeBlock: StudyBlock | null;
  hasLinkedParent: boolean;
  requireParentFocusApproval?: boolean;
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory?: FocusApprovalRequest[];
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
    timeoutApprovalIstekId?: number;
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
  focusReflections?: FocusSelfReflection[];
  mistakeCards?: MistakeCard[];
  onSaveReflection?: (input: Omit<FocusSelfReflection, 'id' | 'createdAt'>) => Promise<void>;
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
  approvalHistory = [],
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
  focusReflections = [],
  mistakeCards = [],
  onSaveReflection,
}: FocusModeViewProps) {
  const { themeMode, setThemeMode } = useThemeA11y();
  const waitingBlocks = blocks.filter((b) => b.durum === 'bekliyor');
  const selectedBlock = activeBlock ?? waitingBlocks[0] ?? null;

  const targetSeconds = (selectedBlock?.sureDk ?? 50) * 60;
  const [remainingSeconds, setRemainingSeconds] = useState(targetSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [distractionCount, setDistractionCount] = useState(0);
  const [ritualChecked, setRitualChecked] = useState<string[]>([]);
  const [ritualLogs, setRitualLogs] = useState(() => readFocusRitualLog(profile.uid));
  const [ritualSavedNotice, setRitualSavedNotice] = useState(false);
  const ritualStats = useMemo(() => computeRitualImpactStats(ritualLogs), [ritualLogs]);
  const ritualAllDone = ritualChecked.length === FOCUS_PREP_RITUAL_ITEMS.length;
  const [warnings, setWarnings] = useState<WarningEvent[]>([]);
  const [simulatedUrl, setSimulatedUrl] = useState('');
  const [urlValidationError, setUrlValidationError] = useState<string | null>(null);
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
  const [completeValidationError, setCompleteValidationError] = useState<string | null>(null);
  const [isOledFullscreen, setIsOledFullscreen] = useState(false);
  const [showMiniNotesDrawer, setShowMiniNotesDrawer] = useState(false);
  const [sideTab, setSideTab] = useState<'tools' | 'history' | 'solver'>('tools');
  const [parentDecisionBanner, setParentDecisionBanner] = useState<{
    type: 'approved' | 'rejected';
    title: string;
    note?: string | null;
  } | null>(null);
  const [pendingReflection, setPendingReflection] = useState<{
    blockId: number;
    dersAdi: string;
    konuNotu?: string | null;
  } | null>(null);
  const [inlineReflRating, setInlineReflRating] = useState<FocusReflectionRating | null>(null);
  const [inlineReflNote, setInlineReflNote] = useState('');
  const [inlineReflAuto, setInlineReflAuto] = useState(false);
  const [isSavingInlineRefl, setIsSavingInlineRefl] = useState(false);
  const prevThemeBeforeOledRef = useRef<ThemeMode>(themeMode);
  const hasAutoCompletedRef = useRef(false);
  const trackedApprovalRef = useRef<{ istekId: number; dersAdi: string } | null>(null);
  const autoOpenedQuizForRequestIdRef = useRef<number | null>(null);

  const needsParentApproval = hasLinkedParent && requireParentFocusApproval;

  const isOledFullscreenRef = useRef(false);
  isOledFullscreenRef.current = isOledFullscreen;
  const setThemeModeRef = useRef(setThemeMode);
  setThemeModeRef.current = setThemeMode;

  const lockdownBridge = useFocusLockdownBridge({
    isRunning,
    sessionId: String(selectedBlock?.blockId ?? 'default'),
    blockedSites,
    onDistractionLogged: (ev) => {
      if (ev.source === 'visibility_api' || ev.source === 'extension') {
        setDistractionCount((c) => c + 1);
      }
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

  const waitingCompletionApproval =
    pendingFocusApprovals.find(
      (p) =>
        p.durum === 'bekliyor' &&
        p.markCompleted === true &&
        (!selectedBlock || p.blockId === selectedBlock.blockId)
    ) ??
    pendingFocusApprovals.find((p) => p.durum === 'bekliyor' && p.markCompleted === true) ??
    null;

  const waitingParentApproval =
    waitingCompletionApproval ??
    pendingFocusApprovals.find((p) => p.durum === 'bekliyor' && !p.markCompleted) ??
    null;

  const [approvalRemainingMs, setApprovalRemainingMs] = useState<number>(() =>
    waitingCompletionApproval
      ? getApprovalTimeoutRemainingMs(waitingCompletionApproval.createdAt)
      : PARENT_APPROVAL_TIMEOUT_MS
  );
  const isApprovalTimedOutNow = Boolean(
    waitingCompletionApproval && approvalRemainingMs <= 0
  );

  // Aktif onay isteğini takip et (veli diğer sekmeden yanıtladığında yakalamak için)
  useEffect(() => {
    if (waitingParentApproval) {
      trackedApprovalRef.current = {
        istekId: waitingParentApproval.istekId,
        dersAdi: waitingParentApproval.dersAdi || selectedBlock?.dersAdi || 'Odak Oturumu',
      };
    }
  }, [waitingParentApproval, selectedBlock?.dersAdi]);

  // 5 dakikalık geri sayımı saniyede bir güncelle; süre dolunca doğrulama sorularını aç
  useEffect(() => {
    if (!waitingCompletionApproval) {
      setApprovalRemainingMs(PARENT_APPROVAL_TIMEOUT_MS);
      return;
    }
    const updateRemaining = () => {
      const rem = getApprovalTimeoutRemainingMs(waitingCompletionApproval.createdAt);
      setApprovalRemainingMs(rem);
      if (rem <= 0 && autoOpenedQuizForRequestIdRef.current !== waitingCompletionApproval.istekId) {
        autoOpenedQuizForRequestIdRef.current = waitingCompletionApproval.istekId;
        setShowProofQuiz(true);
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [waitingCompletionApproval]);

  // Veli onayladığında oturumu anlık bitir; reddederse öğrenciye mesajı göster
  useEffect(() => {
    const tracked = trackedApprovalRef.current;
    if (!tracked) return;
    const resolved = approvalHistory.find((h) => h.istekId === tracked.istekId);
    if (!resolved) return;

    trackedApprovalRef.current = null;
    if (resolved.durum === 'onaylandi') {
      setIsRunning(false);
      setShowProofQuiz(false);
      setParentDecisionBanner({
        type: 'approved',
        title: `Veliniz "${resolved.dersAdi || tracked.dersAdi}" oturumunu onayladı!`,
        note: resolved.veliNotu,
      });
      setBreakSubjectName(resolved.dersAdi || tracked.dersAdi);
      setShowSmartBreak(true);
    } else if (resolved.durum === 'reddedildi') {
      setShowProofQuiz(false);
      setParentDecisionBanner({
        type: 'rejected',
        title: `Veliniz "${resolved.dersAdi || tracked.dersAdi}" oturumunu henüz bitirmenizi onaylamadı.`,
        note: resolved.veliNotu,
      });
    } else if (resolved.durum === 'zaman_asimi') {
      setShowProofQuiz(false);
    }
  }, [approvalHistory]);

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
      setCompleteValidationError(null);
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

  useEffect(() => {
    setSelectedSound(profile.odakSesiTercihi ?? 'sessiz');
  }, [profile.odakSesiTercihi]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isOledFullscreen) {
        setIsOledFullscreen(false);
        setThemeMode(prevThemeBeforeOledRef.current === 'oled' ? 'dark' : prevThemeBeforeOledRef.current);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [isOledFullscreen, setThemeMode]);

  // D3: Ses motorunu odak durumu veya önizleme seçimi ile senkronize et
  useEffect(() => {
    if ((isRunning || previewAudio) && selectedSound !== 'sessiz') {
      focusSoundEngine.start(selectedSound);
    } else {
      focusSoundEngine.stop();
    }
  }, [isRunning, previewAudio, selectedSound]);

  // Bileşen kapanırken ses motorunu ve OLED tam ekran temasını temizle
  useEffect(() => {
    return () => {
      focusSoundEngine.stop();
      if (isOledFullscreenRef.current) {
        const restored =
          prevThemeBeforeOledRef.current === 'oled' ? 'dark' : prevThemeBeforeOledRef.current;
        setThemeModeRef.current(restored);
        if (document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => undefined);
        }
      }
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
        completed: true,
        requireParentApproval: needsParentApproval,
      }).then((res) => {
        if (res?.approvalRequest) {
          trackedApprovalRef.current = {
            istekId: res.approvalRequest.istekId,
            dersAdi: completedSubject,
          };
        } else if (!res || res.status === 'saved') {
          setBreakSubjectName(completedSubject);
          setShowSmartBreak(true);
        }
      });
    }
  }, [
    collectTotalPausedMinutes,
    distractionCount,
    isRunning,
    needsParentApproval,
    onSessionSaved,
    proofLockEnabled,
    remainingSeconds,
    selectedBlock,
  ]);

  // Tarayıcı pencere odak kaybı (blur) dinleyicisi (visibilitychange useFocusLockdownBridge ile tek merkezden sayılır)
  const hasModalOpen =
    showEarlyStopModal || showProofQuiz || showMiniQuiz || showMicroStart || showSmartBreak;

  useEffect(() => {
    if (!isRunning || hasModalOpen) return;

    let blurTimer: number | null = null;
    const handleWindowBlur = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        if (document.hidden || document.hasFocus()) return;
        const now = Date.now();
        if (now - lastBlurTimestampRef.current < 1200) return;
        lastBlurTimestampRef.current = now;

        const timeStr = formatTimeWithSeconds24h(now);
        setDistractionCount((c) => c + 1);
        setWarnings((prev) => [
          { id: now, time: timeStr, reason: 'Tarayıcı penceresi odak kaybetti' },
          ...prev.slice(0, 4),
        ]);
      }, 150);
    };

    window.addEventListener('blur', handleWindowBlur);

    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [hasModalOpen, isRunning]);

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

  useEffect(() => {
    const handleShortcuts = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.code === 'Space' && !hasModalOpen && !waitingParentApproval && !isSaving) {
        e.preventDefault();
        setIsRunning((prev) => !prev);
      } else if (e.key.toLowerCase() === 'n' && !hasModalOpen) {
        e.preventDefault();
        setShowMiniNotesDrawer((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [hasModalOpen, waitingParentApproval, isSaving]);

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
    if (!simulatedUrl.trim()) {
      setUrlValidationError('Lütfen kontrol etmek için bir site adresi girin (örn. instagram.com).');
      return;
    }
    setUrlValidationError(null);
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

  const finalizeSessionAndBreak = async (
    bonusXp = 0,
    timeoutApprovalIstekId?: number
  ) => {
    if (!selectedBlock || isSaving) return;
    const completedSubject = selectedBlock.dersAdi;
    setPreviewAudio(false);
    setIsSaving(true);
    setIsRunning(false);
    try {
      if (bonusXp > 0) {
        onAwardXp?.(bonusXp, 'Kanıtlı Odak Kilidi');
        setProofBadgeNotice(`Kanıtlanmış Odak (+${bonusXp} XP) rozeti kazanıldı!`);
      }
      const outcome = calculateSessionOutcome({
        targetMinutes: selectedBlock.sureDk,
        elapsedSeconds,
        distractionCount,
      });
      const res = await onSessionSaved({
        blockId: selectedBlock.blockId,
        dersAdi: completedSubject,
        molaVerilenDk: collectTotalPausedMinutes(),
        ...outcome,
        completed: true,
        requireParentApproval:
          timeoutApprovalIstekId !== undefined ? false : needsParentApproval,
        timeoutApprovalIstekId,
      });
      if (res?.status === 'awaiting_parent' && res.approvalRequest) {
        trackedApprovalRef.current = {
          istekId: res.approvalRequest.istekId,
          dersAdi: completedSubject,
        };
        return;
      }
      if (!res || res.status === 'saved') {
        trackedApprovalRef.current = null;
        if (onSaveReflection) {
          setPendingReflection({
            blockId: selectedBlock.blockId,
            dersAdi: completedSubject,
            konuNotu: selectedBlock.konuNotu ?? null,
          });
          setInlineReflRating(null);
          setInlineReflNote('');
          setInlineReflAuto(false);
        }
        setBreakSubjectName(completedSubject);
        setShowSmartBreak(true);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCompleteNow = async () => {
    if (!selectedBlock || isSaving || waitingCompletionApproval) return;
    const gate = canCompleteFocusSession({
      targetMinutes: selectedBlock.sureDk,
      elapsedSeconds,
    });
    if (!gate.allowed) {
      setCompleteValidationError(
        gate.message ??
          `Oturumu tamamlamak için en az ${gate.minRequiredSeconds} saniye odaklanmalısın.`
      );
      return;
    }
    setCompleteValidationError(null);
    setParentDecisionBanner(null);
    setPreviewAudio(false);

    if (needsParentApproval) {
      setIsRunning(false);
      setIsSaving(true);
      try {
        const outcome = calculateSessionOutcome({
          targetMinutes: selectedBlock.sureDk,
          elapsedSeconds,
          distractionCount,
        });
        const res = await onSessionSaved({
          blockId: selectedBlock.blockId,
          dersAdi: selectedBlock.dersAdi,
          molaVerilenDk: collectTotalPausedMinutes(),
          ...outcome,
          kesintiNedeni: 'Oturumu tamamlama onayı bekleniyor',
          completed: true,
          requireParentApproval: true,
        });
        if (res?.approvalRequest) {
          trackedApprovalRef.current = {
            istekId: res.approvalRequest.istekId,
            dersAdi: selectedBlock.dersAdi,
          };
        } else if (!res || res.status === 'saved') {
          setBreakSubjectName(selectedBlock.dersAdi);
          setShowSmartBreak(true);
        }
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (proofLockEnabled) {
      setIsRunning(false);
      setShowProofQuiz(true);
      return;
    }
    await finalizeSessionAndBreak(0);
  };

  const handleToggleOledFullscreen = () => {
    if (!isOledFullscreen) {
      if (themeMode !== 'oled') {
        prevThemeBeforeOledRef.current = themeMode;
      }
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
    setPreviewAudio(false);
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
    setPreviewAudio(false);
    setIsSaving(true);
    setIsRunning(false);
    try {
      const outcome = calculateSessionOutcome({
        targetMinutes: selectedBlock.sureDk,
        elapsedSeconds: Math.max(10, elapsedSeconds),
        distractionCount,
        earlyStopReason,
      });
      const res = await onSessionSaved({
        blockId: selectedBlock.blockId,
        dersAdi: selectedBlock.dersAdi,
        molaVerilenDk: collectTotalPausedMinutes(),
        ...outcome,
        completed: false,
        requireParentApproval: needsParentApproval,
      });
      if (res?.approvalRequest) {
        trackedApprovalRef.current = {
          istekId: res.approvalRequest.istekId,
          dersAdi: selectedBlock.dersAdi,
        };
      }
      setShowEarlyStopModal(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Odak Modu
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Odak Modu
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassActionButton
            variant={isOledFullscreen ? 'emerald' : 'secondary'}
            size="md"
            onClick={handleToggleOledFullscreen}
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
          </GlassActionButton>
          {isBrowserNoticeDismissed && (
            <GlassActionButton
              variant="secondary"
              size="md"
              onClick={() => handleToggleBrowserNotice(false)}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              Tarayıcı Sınırı Bilgisini Göster
            </GlassActionButton>
          )}
          <GlassActionButton
            variant="secondary"
            size="md"
            onClick={() => {
              setBreakSubjectName(selectedBlock?.dersAdi);
              setShowSmartBreak(true);
            }}
          >
            Akıllı Mola Egzersizini Aç ({profile.molaSuresiDk} dk)
          </GlassActionButton>
          {onGenerateMiniQuiz && (
            <GlassActionButton
              variant="primary"
              size="md"
              onClick={() => setShowMiniQuiz(true)}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Konu Pekiştirme Mini Quizi
            </GlassActionButton>
          )}
        </div>
      </div>

      {pendingReflection && onSaveReflection && !showSmartBreak && (
        <section
          aria-label="Odak sonu 10 saniye öz-değerlendirme"
          data-testid="focus-inline-reflection"
          className="tc-glass-panel rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Odak Sonu 10 sn Öz-Değerlendirme · {pendingReflection.dersAdi}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Konu nasıl oturdu? İki dokunuşla kaydet, gerekirse yarın için 30 dk kısa tekrar eklensin.
              </p>
            </div>
            <GlassInteractiveButton
              contentClassName="relative z-10 inline-flex items-center"
              onClick={() => setPendingReflection(null)}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1f2633]"
            >
              Şimdi Geç
            </GlassInteractiveButton>
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'peki', label: 'Pekiydi' },
              { id: 'tekrar', label: 'Tekrar Gerekir' },
              { id: 'zorlandim', label: 'Zorlandım' },
            ] as const).map((opt) => (
              <GlassActionButton
                key={opt.id}
                type="button"
                size="sm"
                variant={inlineReflRating === opt.id ? 'primary' : 'secondary'}
                onClick={() => {
                  setInlineReflRating(opt.id);
                  setInlineReflAuto(opt.id !== 'peki');
                }}
              >
                {opt.label}
              </GlassActionButton>
            ))}
          </div>
          {inlineReflRating && (
            <div className="space-y-2.5 pt-1">
              <input
                type="text"
                value={inlineReflNote}
                onChange={(e) => setInlineReflNote(e.target.value)}
                placeholder="İsteğe bağlı 1 satır not (örn. Denklemler tekrar edilecek)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {inlineReflRating !== 'peki' ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={inlineReflAuto}
                      onChange={(e) => setInlineReflAuto(e.target.checked)}
                      className="accent-sky-600"
                    />
                    Yarın programa 30 dk kısa tekrar bloğu ekle
                  </label>
                ) : (
                  <span className="text-xs text-emerald-700 dark:text-emerald-300">
                    Konunun oturduğu kaydedilecek.
                  </span>
                )}
                <GlassActionButton
                  type="button"
                  size="sm"
                  variant="emerald"
                  disabled={isSavingInlineRefl}
                  onClick={async () => {
                    if (!inlineReflRating || isSavingInlineRefl) return;
                    setIsSavingInlineRefl(true);
                    try {
                      await onSaveReflection({
                        blockId: pendingReflection.blockId,
                        dersAdi: pendingReflection.dersAdi,
                        konuNotu: pendingReflection.konuNotu ?? null,
                        rating: inlineReflRating,
                        note: inlineReflNote.trim() || null,
                        autoScheduledReview: inlineReflRating !== 'peki' && inlineReflAuto,
                      });
                      setPendingReflection(null);
                    } finally {
                      setIsSavingInlineRefl(false);
                    }
                  }}
                >
                  Kaydet
                </GlassActionButton>
              </div>
            </div>
          )}
        </section>
      )}

      {proofBadgeNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {proofBadgeNotice}
          </span>
          <GlassInteractiveButton
            contentClassName="relative z-10 inline-flex items-center justify-center"
            onClick={() => setProofBadgeNotice(null)}
            aria-label="Bildirimi kapat"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </GlassInteractiveButton>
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
          <GlassActionButton
            variant="secondary"
            iconOnly
            onClick={() => handleToggleBrowserNotice(true)}
            aria-label="Tarayıcı Sınırı Bilgilendirmesi kutusunu kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>
      )}

      {parentDecisionBanner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-xs leading-relaxed ${
            parentDecisionBanner.type === 'approved'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100'
              : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {parentDecisionBanner.type === 'approved' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold">{parentDecisionBanner.title}</p>
              {parentDecisionBanner.note && (
                <p className="mt-0.5">
                  <strong>Veli Mesajı:</strong> {parentDecisionBanner.note}
                </p>
              )}
            </div>
          </div>
          <GlassInteractiveButton
            contentClassName="relative z-10 inline-flex items-center justify-center"
            onClick={() => setParentDecisionBanner(null)}
            aria-label="Veli yanıt bildirimini kapat"
            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </GlassInteractiveButton>
        </div>
      )}

      {/* A3: Veli onayı bekleniyor & 5 dakika zaman aşımı sayacı */}
      {waitingCompletionApproval ? (
        <div
          role="status"
          data-testid="parent-approval-waiting-banner"
          className="rounded-xl border border-sky-300 bg-sky-50/90 p-4 text-xs leading-relaxed text-sky-950 dark:border-sky-500/40 dark:bg-sky-950/30 dark:text-sky-100 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-sm">
                  {isApprovalTimedOutNow
                    ? `5 Dk Yanıt Süresi Doldu (${waitingCompletionApproval.dersAdi || 'Odak Oturumu'})`
                    : `Veli Onayı Bekleniyor (${waitingCompletionApproval.dersAdi || 'Odak Oturumu'})`}
                </p>
                <p className="mt-0.5">
                  {isApprovalTimedOutNow
                    ? 'Velinizden 5 dakika içinde yanıt gelmedi. Şimdi doğrulama sorularını yanıtlayarak oturumu tamamlayabilirsiniz.'
                    : 'Oturumu tamamlama mesajı velinize anlık olarak iletildi. Veliniz onayladığında oturum otomatik biter; 5 dakika içinde yanıt gelmezse doğrulama sorularıyla tamamlayabilirsiniz.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                data-testid="parent-approval-countdown"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 font-mono-tabular text-xs font-bold text-sky-900 dark:border-sky-500/35 dark:bg-[#0d1522] dark:text-sky-200"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {isApprovalTimedOutNow
                  ? '00:00 · Süre Doldu'
                  : `Kalan: ${formatApprovalCountdown(approvalRemainingMs)}`}
              </span>
              {isApprovalTimedOutNow && (
                <GlassActionButton
                  type="button"
                  variant="emerald"
                  size="sm"
                  onClick={() => setShowProofQuiz(true)}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Sorularla Oturumu Tamamla
                </GlassActionButton>
              )}
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-200/80 dark:bg-sky-900/50">
            <div
              className="h-full bg-sky-600 transition-all duration-500 dark:bg-sky-400"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    Math.round((approvalRemainingMs / PARENT_APPROVAL_TIMEOUT_MS) * 100)
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      ) : (
        waitingParentApproval && (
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
        )
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Sol: Odak sayacı + D3 Odak Sesleri */}
        <section className="space-y-6 lg:col-span-7">
          <div className="tc-glass-panel overflow-hidden rounded-2xl">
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

                  <div className="flex flex-wrap items-center gap-2">
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => setShowMiniNotesDrawer((v) => !v)}
                    >
                      <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                      Mini Notlar
                    </GlassActionButton>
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
                </div>

                {/* Odak Öncesi Kişisel Hata İpucu (#2) */}
                {!isRunning && (() => {
                  const preFocusTip = buildPreFocusMistakeTip(mistakeCards, selectedBlock.dersAdi);
                  if (!preFocusTip) return null;
                  return (
                    <div
                      data-testid="pre-focus-mistake-tip"
                      className="mt-4 rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-left dark:border-amber-500/35 dark:bg-amber-950/25"
                    >
                      <p className="font-mono-tabular text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Odak Öncesi Kişisel İpucu · {preFocusTip.subject} · {preFocusTip.dominantLabel} · {preFocusTip.totalCards} kayıt
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-950 dark:text-amber-100">
                        {preFocusTip.hintText}
                      </p>
                      {preFocusTip.recentTopic && (
                        <p className="mt-1 text-[11px] text-amber-800/90 dark:text-amber-200/80">
                          Son dikkat edilecek konu: {preFocusTip.recentTopic}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Odak Öncesi 20 Saniyelik Hazırlık Ritüeli */}
                {!isRunning && (
                  <div
                    data-testid="focus-prep-ritual-card"
                    className="mt-4 rounded-xl border border-sky-200/80 bg-sky-50/55 px-4 py-3.5 text-left dark:border-sky-500/30 dark:bg-sky-950/20"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-sky-950 dark:text-sky-100">
                        Odak Öncesi 20 sn Hazırlık Ritüeli ({ritualChecked.length}/{FOCUS_PREP_RITUAL_ITEMS.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const next = appendFocusRitualLog(profile.uid, {
                            dateIso: new Date().toISOString(),
                            completedAll: ritualAllDone,
                            checkedCount: ritualChecked.length,
                            distractionCount,
                          });
                          setRitualLogs(next);
                          setRitualSavedNotice(true);
                          window.setTimeout(() => setRitualSavedNotice(false), 2500);
                        }}
                        className="text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {ritualSavedNotice ? 'Kaydedildi' : 'Ritüeli Kaydet'}
                      </button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {FOCUS_PREP_RITUAL_ITEMS.map((item) => {
                        const checked = ritualChecked.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors ${
                              checked
                                ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-100'
                                : 'border-slate-200/80 bg-white/70 text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setRitualChecked((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((id) => id !== item.id)
                                    : [...prev, item.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-emerald-600"
                            />
                            <span>{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
                      {ritualStats.message}
                    </p>
                  </div>
                )}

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
                  <GlassSegmentedControl
                    ariaLabel="Odak ses ortamı seçimi"
                    roleMode="group"
                    layout="wrap"
                    size="sm"
                    className="mt-3"
                    value={selectedSound}
                    onChange={handleSoundSelect}
                    options={SOUND_OPTIONS}
                  />
                </div>

                {/* Kontrol butonları */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <GlassActionButton
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      setCompleteValidationError(null);
                      setPreviewAudio(false);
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
                      });
                    }}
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
                  </GlassActionButton>

                  {!isRunning && elapsedSeconds === 0 && (
                    <GlassActionButton
                      variant="emerald"
                      size="lg"
                      onClick={() => setShowMicroStart(true)}
                    >
                      <Flame className="h-4 w-4" aria-hidden="true" />
                      2 Dk ile Başla
                    </GlassActionButton>
                  )}

                  {!isRunning && elapsedSeconds > 0 && (
                    <GlassActionButton
                      variant="secondary"
                      size="lg"
                      disabled={isSaving}
                      onClick={handleResetTimer}
                      aria-label="Zamanlayıcıyı sıfırla"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Sıfırla
                    </GlassActionButton>
                  )}

                  <GlassActionButton
                    variant="emerald"
                    size="lg"
                    disabled={isSaving || Boolean(waitingCompletionApproval)}
                    onClick={handleCompleteNow}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {waitingCompletionApproval
                      ? isApprovalTimedOutNow
                        ? 'Sorularla Tamamla'
                        : 'Veli Onayı Bekleniyor'
                      : 'Oturumu Tamamla'}
                  </GlassActionButton>

                  <GlassActionButton
                    variant="secondary"
                    size="lg"
                    disabled={isSaving}
                    onClick={() => setShowEarlyStopModal(true)}
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    {needsParentApproval ? 'Oturumu Kapat (Veli Onayı)' : 'Erken Bitir'}
                  </GlassActionButton>
                </div>

                {completeValidationError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200"
                  >
                    {completeValidationError}
                  </p>
                )}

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
                      <GlassActionButton
                        variant="secondary"
                        size="md"
                        disabled={isSaving}
                        onClick={() => setShowEarlyStopModal(false)}
                      >
                        Vazgeç
                      </GlassActionButton>
                      <GlassActionButton
                        variant="primary"
                        size="md"
                        disabled={isSaving}
                        onClick={handleConfirmEarlyStop}
                      >
                        {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {needsParentApproval ? 'Veliden Onay İste' : 'Kesintiyi Kaydet'}
                      </GlassActionButton>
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
        </section>

        {/* Sağ: Sekmeli Destek Alanı (Korumalar / Ritim & Geçmiş / Soru Çözücü) */}
        <section className="space-y-4 lg:col-span-5">
          <GlassSegmentedControl<'tools' | 'history' | 'solver'>
            ariaLabel="Odak modu yan araç sekmeleri"
            roleMode="tablist"
            layout="wrap"
            value={sideTab}
            onChange={setSideTab}
            options={[
              { id: 'tools', label: 'Korumalar' },
              { id: 'history', label: 'Geçmiş & Ritim' },
              { id: 'solver', label: 'Soru Çözücü' },
            ]}
          />

          {sideTab === 'tools' && (
          <>
          {/* Özellik 6: Canlı Sekme Koruması & Eklenti Köprüsü */}
          <div className="tc-glass-panel rounded-2xl p-5 space-y-3">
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
              <GlassActionButton
                variant="secondary"
                size="xs"
                onClick={lockdownBridge.pingExtension}
              >
                Köprüyü Doğrula
              </GlassActionButton>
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

          <div className="tc-glass-panel rounded-2xl p-5 sm:p-6">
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
                aria-invalid={Boolean(urlValidationError)}
                onChange={(e) => {
                  setSimulatedUrl(e.target.value);
                  if (urlValidationError) setUrlValidationError(null);
                }}
                placeholder="Örn: instagram.com veya youtube.com"
                className="w-full min-h-[40px] sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
              />
              <GlassActionButton type="submit" variant="primary" size="md">
                Kontrol Et
              </GlassActionButton>
            </form>
            {urlValidationError && (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
              >
                {urlValidationError}
              </p>
            )}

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
          </>
          )}

          {sideTab === 'history' && (
          <>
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

          {(() => {
            const reflStats = buildReflectionSummaryStats(focusReflections);
            if (reflStats.total === 0) return null;
            return (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Öz-Değerlendirme Özeti ({reflStats.total})
                  </h2>
                  <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                    Peki: {reflStats.pekiCount} · Tekrar: {reflStats.tekrarCount} · Zor: {reflStats.zorlandimCount}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {focusReflections.slice(0, 3).map((r) => (
                    <li
                      key={r.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {r.dersAdi}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="text-sky-800 dark:text-sky-300">
                        {r.rating === 'peki' ? 'Pekiydi' : r.rating === 'tekrar' ? 'Tekrar Gerekir' : 'Zorlandım'}
                      </span>
                      {r.note ? ` — ${r.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}
          </>
          )}

          {sideTab === 'solver' && (
          <QuestionSolverCard
            defaultSubject={selectedBlock?.dersAdi || 'Matematik'}
            activeAiConnection={activeAiConnection}
            lastModelUsed={lastModelUsed}
            onAskQuestion={onAskQuestion}
            onAddMistakeCard={onAddMistakeCard}
            onExtractMistakeCard={onExtractMistakeCard}
            onOpenSettings={onOpenAiSettings}
          />
          )}
        </section>
      </div>

      <ExamAnxietyBrakeCard
        onStartCalmMicroBlock={
          selectedBlock && !waitingCompletionApproval
            ? () => {
                hasAutoCompletedRef.current = false;
                setRemainingSeconds(600);
                setIsRunning(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            : undefined
        }
      />

      <div
        aria-label="Odak modu klavye kısayolları"
        data-testid="focus-shortcuts-hint"
        className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-200/80 bg-white/60 px-4 py-2 text-[11px] text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017]/60 dark:text-slate-400"
      >
        <span>
          <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
            Space
          </kbd>{' '}
          Başlat / Duraklat
        </span>
        <span>
          <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
            N
          </kbd>{' '}
          Mini Not Çekmecesi
        </span>
        <span>
          <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
            Esc
          </kbd>{' '}
          Açık Pencereyi Kapat
        </span>
      </div>

      <SmartBreakOverlay
        isOpen={showSmartBreak}
        durationMinutes={profile.molaSuresiDk || 10}
        subjectName={breakSubjectName ?? selectedBlock?.dersAdi}
        studentId={profile.id}
        reflectionPrompt={
          pendingReflection && onSaveReflection
            ? {
                subject: pendingReflection.dersAdi,
                topic: pendingReflection.konuNotu,
                onSave: async ({ rating, note, autoScheduleReview }) => {
                  await onSaveReflection({
                    blockId: pendingReflection.blockId,
                    dersAdi: pendingReflection.dersAdi,
                    konuNotu: pendingReflection.konuNotu ?? null,
                    rating,
                    note: note || null,
                    autoScheduledReview: autoScheduleReview,
                  });
                  setPendingReflection(null);
                },
                onDismiss: () => setPendingReflection(null),
              }
            : null
        }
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
          energyScore={3}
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
        subject={
          waitingCompletionApproval?.dersAdi || selectedBlock?.dersAdi || 'Matematik'
        }
        topic={selectedBlock?.konuNotu}
        durationMin={Math.max(
          1,
          Math.round(elapsedSeconds / 60) ||
            waitingCompletionApproval?.gerceklesenSure ||
            selectedBlock?.sureDk ||
            25
        )}
        onPassed={(xp) => {
          setShowProofQuiz(false);
          const timedOutId =
            waitingCompletionApproval && isApprovalTimedOutNow
              ? waitingCompletionApproval.istekId
              : undefined;
          void finalizeSessionAndBreak(xp, timedOutId);
        }}
        onReturnToExtraStudy={() => {
          setShowProofQuiz(false);
          hasAutoCompletedRef.current = false;
          setRemainingSeconds((prev) => prev + 300);
          setIsRunning(true);
        }}
        onClose={() => setShowProofQuiz(false)}
      />

      <FocusMiniNotesDrawer
        isOpen={showMiniNotesDrawer}
        userUid={profile.uid}
        dersAdi={selectedBlock?.dersAdi ?? 'Genel'}
        onClose={() => setShowMiniNotesDrawer(false)}
      />
    </div>
  );
}
