// src/components/WeeklyPlannerView.tsx
// Haftalık ders programı, AI Koç pasif-gün bildirim bandı, manuel blok ekleme,
// haftalık müsaitlik penceresi ve ders saat hedefleri görünümü.

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Compass,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flame,
  GripVertical,
  HeartPulse,
  Loader2,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Printer,
  ScanLine,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AcademicToolkitState,
  AutopilotPlanSlot,
  CoachFeedback,
  CoachLog,
  ExamCalendarEvent,
  FamilyBusyWindow,
  FocusSession,
  ParentAutonomyLevel,
  ParentGoalContract,
  PeakEnergySlot,
  RecurringFixedCategory,
  RecurringFixedSlot,
  StudyBlock,
  SubjectPreference,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import {
  FIXED_CATEGORY_LABELS,
  checkTimestampOverlapsFixedWindows,
  expandRecurringFixedSlotsToBusyWindows,
  sanitizeRecurringFixedSlots,
} from '../utils/coachingSuite2';
import {
  AUTONOMY_LEVEL_CONFIG,
  computeStreakWithFreezes,
  findFamilyBusyConflicts,
  getRemainingWeeklyRestDays,
  pickSlotAvoidingFamilyWindows,
} from '../utils/roleEnhancements';
import {
  ENERGY_WINDOW_PRESETS,
  optimizeBlocksForEnergyWindow,
  resolveEnergyWindow,
} from '../utils/calendarAndEnergy';
import { createWeeklyScheduleIcsContent } from '../utils/powerSuite';
import { IcsCalendarImportCard } from './StudentPack8Tools';
import { buildStudentGoalResponsePatch } from '../utils/jointGoalReport';
import {
  CURRICULUM_CATALOG,
  buildPrintableScheduleHtml,
  buildSmartBoostFromAcademicState,
  buildStudentWeeklyProgressReportHtml,
  computeCurriculumProgress,
  computeStudentWeeklyReportMetrics,
  getCurriculumCatalogForProfile,
  getUpcomingExamsWithCountdown,
  isMistakeReviewDue,
  isValidYmdDate,
  toYmdLocal,
} from '../utils/academicFeatures';
import {
  buildAutopilotRebalancePlan,
  recommendIdealBlockForSubject,
} from '../utils/smartFeatures';
import {
  computeSubjectWeeklyBalance,
  pickNextOpenStudySlot,
} from '../utils/coachingInsights';
import { DEFAULT_AVAILABILITY } from '../utils/demoSeed';
import { formatTime24h } from '../utils/timeFormat';
import { AutopilotModal } from './AutopilotModal';
import { ContractRewardBar } from './ContractRewardBar';
import { FocusXrayCard } from './FocusXrayCard';
import {
  GLASS_SPRING,
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
  useReducedMotionPref,
} from './GlassMotionControls';
import { TimePicker24h } from './TimePicker24h';
import { ZenTodayMode } from './ZenTodayMode';
import { StudentHomePeaceStrip } from './FamilyAndTeacherExtras';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ExamScheduleScannerModal } from './ExamScheduleScannerModal';
import { RescueWeekBanner } from './RescueWeekBanner';
import { RescheduleDiffPreviewModal } from './RescheduleDiffPreviewModal';
import { MicroStartDrawer } from './MicroStartDrawer';
import { RewardProgressWallet } from './RewardProgressWallet';
import { WeeklyComparisonCard } from './WeeklyComparisonCard';
import {
  DailyHabitChainCard,
  printWeeklyWallPlan,
} from './StudentExpansionNextTools';
import { BurnoutEarlyWarningCard } from './QualityEnhancements';
import { CollapsibleToolCard } from './CollapsibleToolCard';
import { GhostSelfPaceCard } from './StudentWowTools';
import {
  pickTodayPrimaryFocusBlock,
  readSimpleUiMode,
  saveSimpleUiMode,
  type PlannerCategoryTab,
} from '../utils/uiSimplify';
import { callRescueWeekAi } from '../lib/v2Service';
import type { RescuedBlockSuggestion } from '../types/timecoach';
import type { NudgeCopyResult } from '../utils/phase4Features';

interface WeeklyPlannerViewProps {
  profile: UserProfile;
  xpTotal?: number;
  blocks: StudyBlock[];
  sessions?: FocusSession[];
  analysis: WeeklyAnalysis;
  latestCoachLog: CoachLog | null;
  academicState: AcademicToolkitState;
  goalContract?: ParentGoalContract | null;
  isBusy: boolean;
  scrollToConfigTrigger?: number;
  onStartFocus: (block: StudyBlock) => void;
  onAddBlock: (draft: {
    dersAdi: string;
    konuNotu: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk: number;
  }) => Promise<unknown>;
  onUpdateBlock?: (
    blockId: number,
    updates: {
      dersAdi?: string;
      konuNotu?: string;
      baslangicZamani?: string;
      sureDk?: number;
      molaDk?: number;
    }
  ) => Promise<unknown>;
  onDeleteBlock: (blockId: number) => Promise<void>;
  onApplyAutopilotPlan?: (
    slots: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }>
  ) => Promise<void>;
  onRespondCoach: (logId: number, feedback: CoachFeedback) => Promise<StudyBlock | null>;
  onSaveAvailabilityAndGenerate: (
    haftalikMusaitlik: WeeklyAvailability,
    smartBalance?: boolean
  ) => Promise<void>;
  onOpenCoachTab: () => void;
  onOpenCurriculum?: () => void;
  onAddExamEvent: (input: Omit<ExamCalendarEvent, 'id'>) => void;
  onDeleteExamEvent: (eventId: string) => void;
  remindersSupported?: boolean;
  remindersEnabled?: boolean;
  reminderPermission?: NotificationPermission;
  reminderAlertsCount?: number;
  nudgePreview?: NudgeCopyResult | null;
  onToggleReminders?: () => Promise<{ ok: boolean; reason?: string }>;
  onSendSampleNudge?: () => Promise<{ ok: boolean; message: string }>;
  onBulkAddBlocks?: (
    drafts: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk?: number;
    }>
  ) => Promise<unknown>;
  onApplyRescueWeek?: (suggestions: RescuedBlockSuggestion[]) => Promise<void>;
  onSaveGoalContract?: (input: {
    ogrenciUserId: number;
    haftalikOdakHedefDk?: number;
    haftalikBlokHedef?: number;
    ogrenciNotu?: string;
    ogrenciOnayi?: boolean;
  }) => Promise<ParentGoalContract>;
  familyBusyWindows?: FamilyBusyWindow[];
  autonomyLevel?: ParentAutonomyLevel;
  celebratedMilestoneIds?: string[];
  onActivateRestDay?: (reason?: string) => Promise<void>;
  onOpenSmartOnboarding?: () => void;
}

type FilterMode = 'today' | 'week';
type StatusMetricKey = 'blocks' | 'focus' | 'curriculum' | 'distraction' | 'exams';

const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function toDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'invalid-date';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function WeeklyPlannerView({
  profile,
  xpTotal = 140,
  blocks,
  sessions = [],
  analysis,
  latestCoachLog,
  academicState,
  goalContract = null,
  isBusy,
  scrollToConfigTrigger = 0,
  onStartFocus,
  onAddBlock,
  onUpdateBlock,
  onDeleteBlock,
  onApplyAutopilotPlan,
  onRespondCoach,
  onSaveAvailabilityAndGenerate,
  onOpenCoachTab,
  onOpenCurriculum,
  onAddExamEvent,
  onDeleteExamEvent,
  remindersSupported = false,
  remindersEnabled = false,
  reminderPermission = 'default',
  reminderAlertsCount = 0,
  nudgePreview = null,
  onToggleReminders,
  onSendSampleNudge,
  onBulkAddBlocks,
  onApplyRescueWeek,
  onSaveGoalContract,
  familyBusyWindows = [],
  autonomyLevel = 'rehberli',
  celebratedMilestoneIds = [],
  onActivateRestDay,
  onOpenSmartOnboarding,
}: WeeklyPlannerViewProps) {
  const reduceMotion = useReducedMotionPref();
  const initialAvail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const addBlockFormRef = useRef<HTMLFormElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const reminderMenuRef = useRef<HTMLDivElement>(null);

  const [filter, setFilter] = useState<FilterMode>('today');
  const [plannerTab, setPlannerTab] = useState<PlannerCategoryTab>('plan');
  const [simpleMode, setSimpleMode] = useState<boolean>(() => readSimpleUiMode(profile.uid));
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showReminderMenu, setShowReminderMenu] = useState(false);
  const [activeStatusDetail, setActiveStatusDetail] = useState<StatusMetricKey | null>(null);
  const [openBlockMenuId, setOpenBlockMenuId] = useState<number | null>(null);
  const [showSubjectBalance, setShowSubjectBalance] = useState(false);
  const [subjectBalanceNotice, setSubjectBalanceNotice] = useState<string | null>(null);
  const [subjectBalanceError, setSubjectBalanceError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPlanConfigDrawer, setShowPlanConfigDrawer] = useState(false);
  const [showAutopilotModal, setShowAutopilotModal] = useState(false);
  const [isApplyingAutopilot, setIsApplyingAutopilot] = useState(false);
  const [recommendedMolaDk, setRecommendedMolaDk] = useState<number | null>(null);
  const [showExamScannerModal, setShowExamScannerModal] = useState(false);
  const [showZenToday, setShowZenToday] = useState(false);
  const [microStartBlock, setMicroStartBlock] = useState<StudyBlock | null>(null);
  const [rescueDismissed, setRescueDismissed] = useState(false);
  const [isLoadingRescue, setIsLoadingRescue] = useState(false);
  const [showRescueModal, setShowRescueModal] = useState(false);
  const [rescueSuggestions, setRescueSuggestions] = useState<RescuedBlockSuggestion[]>([]);
  const [rescueSummary, setRescueSummary] = useState('');
  const [rescueSource, setRescueSource] = useState<'ai' | 'fallback'>('ai');
  const [isApplyingRescue, setIsApplyingRescue] = useState(false);
  const [showExamForm, setShowExamForm] = useState(false);
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSubject, setNewExamSubject] = useState('Matematik');
  const [newExamDate, setNewExamDate] = useState(() => toYmdLocal(new Date()));
  const [newExamType, setNewExamType] = useState<'okul_yazilisi' | 'deneme'>('okul_yazilisi');
  const [examFormError, setExamFormError] = useState<string | null>(null);
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [konuNotu, setKonuNotu] = useState('');
  const [selectedCurriculumId, setSelectedCurriculumId] = useState('');
  const [sureDk, setSureDk] = useState(profile.oturumSuresiDk || 50);
  const [manualDate, setManualDate] = useState(() => toYmdLocal(new Date()));
  const [saat, setSaat] = useState('17:00');
  const [formError, setFormError] = useState<string | null>(null);

  // Yarış durumu kilitleri (Race condition & double-submit önleme)
  const addBlockLockRef = useRef(false);
  const autopilotLockRef = useRef(false);
  const [isSubmittingBlock, setIsSubmittingBlock] = useState(false);
  const deleteBlockLockRef = useRef(false);
  const [deletingBlockId, setDeletingBlockId] = useState<number | null>(null);
  const [pendingDeleteBlock, setPendingDeleteBlock] = useState<StudyBlock | null>(null);
  const configLockRef = useRef(false);
  const [isSubmittingConfig, setIsSubmittingConfig] = useState(false);
  const coachLockRef = useRef(false);
  const [isRespondingCoach, setIsRespondingCoach] = useState(false);
  const editLockRef = useRef(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Blok düzenleme modal durumu
  const [editingBlock, setEditingBlock] = useState<StudyBlock | null>(null);
  const [editDersAdi, setEditDersAdi] = useState('');
  const [editKonuNotu, setEditKonuNotu] = useState('');
  const [editSaat, setEditSaat] = useState('17:00');
  const [editSureDk, setEditSureDk] = useState(50);
  const [editError, setEditError] = useState<string | null>(null);

  // Haftalık Program Oluşturucu & Akıllı Dengeleme durumu
  const [musaitGunler, setMusaitGunler] = useState<number[]>(initialAvail.musaitGunler);
  const [baslangicSaati, setBaslangicSaati] = useState(initialAvail.baslangicSaati);
  const [bitisSaati, setBitisSaati] = useState(initialAvail.bitisSaati);
  const [peakEnergySlot, setPeakEnergySlot] = useState<PeakEnergySlot>(
    initialAvail.peakEnergySlot ?? 'aksam'
  );
  const [dersler, setDersler] = useState<SubjectPreference[]>(initialAvail.dersler);
  const [sabitBloklar, setSabitBloklar] = useState<RecurringFixedSlot[]>(() =>
    sanitizeRecurringFixedSlots(initialAvail.sabitBloklar ?? academicState.recurringFixedSlots)
  );
  const [fixedLabel, setFixedLabel] = useState('');
  const [fixedCategory, setFixedCategory] = useState<RecurringFixedCategory>('okul');
  const [fixedDays, setFixedDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [fixedStart, setFixedStart] = useState('08:30');
  const [fixedEnd, setFixedEnd] = useState('15:30');
  const [fixedError, setFixedError] = useState<string | null>(null);
  const [sitelerText, setSitelerText] = useState(
    initialAvail.dikkatDagiticiSiteler.join(', ')
  );
  const [smartBalance, setSmartBalance] = useState(true);
  const [isOptimizingEnergy, setIsOptimizingEnergy] = useState(false);
  const [isRespondingGoal, setIsRespondingGoal] = useState(false);
  const [showGoalAdjust, setShowGoalAdjust] = useState(false);
  const [goalAdjustMins, setGoalAdjustMins] = useState<number>(
    goalContract?.haftalikOdakHedefDk ?? 900
  );
  const [goalStudentNote, setGoalStudentNote] = useState<string>(
    goalContract?.ogrenciNotu ?? ''
  );
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [showReminderExplain, setShowReminderExplain] = useState(false);
  const [planConfigError, setPlanConfigError] = useState<string | null>(null);
  const [plannerActionError, setPlannerActionError] = useState<string | null>(null);
  const [showWeeklyReportModal, setShowWeeklyReportModal] = useState(false);
  const [draggingBlockId, setDraggingBlockId] = useState<number | null>(null);
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null);
  const [movingBlockId, setMovingBlockId] = useState<number | null>(null);
  const [moveStatusNotice, setMoveStatusNotice] = useState<string | null>(null);
  const [isActivatingRestDay, setIsActivatingRestDay] = useState(false);

  useEffect(() => {
    if (!showExportMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    const handleOutside = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, [showExportMenu]);

  useEffect(() => {
    if (!showReminderMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowReminderMenu(false);
    };
    const handleOutside = (e: PointerEvent) => {
      if (reminderMenuRef.current && !reminderMenuRef.current.contains(e.target as Node)) {
        setShowReminderMenu(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, [showReminderMenu]);

  useEffect(() => {
    if (openBlockMenuId === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenBlockMenuId(null);
    };
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-block-action-menu]')) {
        setOpenBlockMenuId(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, [openBlockMenuId]);

  useEffect(() => {
    if (!activeStatusDetail) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveStatusDetail(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeStatusDetail]);

  useEffect(() => {
    if (!editingBlock) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingEdit) {
        setEditingBlock(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [editingBlock, isSavingEdit]);

  useEffect(() => {
    if (!showWeeklyReportModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowWeeklyReportModal(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showWeeklyReportModal]);

  useEffect(() => {
    const avail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
    setMusaitGunler(avail.musaitGunler);
    setBaslangicSaati(avail.baslangicSaati);
    setBitisSaati(avail.bitisSaati);
    setPeakEnergySlot(avail.peakEnergySlot ?? 'aksam');
    setDersler(avail.dersler);
    setSitelerText(avail.dikkatDagiticiSiteler.join(', '));
  }, [profile.haftalikMusaitlik]);

  useEffect(() => {
    if (goalContract) {
      setGoalAdjustMins(goalContract.haftalikOdakHedefDk);
      setGoalStudentNote(goalContract.ogrenciNotu ?? '');
    }
  }, [goalContract]);

  useEffect(() => {
    if (scrollToConfigTrigger > 0) {
      setShowPlanConfigDrawer(true);
    }
  }, [scrollToConfigTrigger]);

  // Sağdan açılan Tek Blok Ekle çekmecesi açıldığında ilk alana odaklan ve Escape ile kapat
  useEffect(() => {
    if (!showAddForm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingBlock) {
        setShowAddForm(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    const raf = window.requestAnimationFrame(() => {
      const firstInput = document.getElementById('manual-ders');
      firstInput?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.cancelAnimationFrame(raf);
    };
  }, [isSubmittingBlock, showAddForm]);

  useEffect(() => {
    if (!showPlanConfigDrawer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingConfig) {
        setShowPlanConfigDrawer(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSubmittingConfig, showPlanConfigDrawer]);

  const toggleDay = (idx: number) => {
    setMusaitGunler((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const addSubject = () => {
    setDersler((prev) => [
      ...prev,
      { dersAdi: 'Biyoloji', haftalikSaatHedefi: 2, oncelik: 'orta' },
    ]);
  };

  const removeSubject = (index: number) => {
    setDersler((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePlanConfigSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (configLockRef.current || isSubmittingConfig) return;
    setPlanConfigError(null);

    if (musaitGunler.length === 0) {
      setPlanConfigError('Haftalık program üretmek için en az bir müsait gün seçmelisin.');
      return;
    }
    const validSubjects = dersler.filter((d) => d.dersAdi.trim().length > 0);
    if (validSubjects.length === 0) {
      setPlanConfigError('En az bir ders eklemelisin.');
      return;
    }
    const invalidHours = validSubjects.find(
      (d) => !Number.isFinite(d.haftalikSaatHedefi) || d.haftalikSaatHedefi < 1 || d.haftalikSaatHedefi > 25
    );
    if (invalidHours) {
      setPlanConfigError(`${invalidHours.dersAdi} dersi için haftalık saat hedefi 1 ile 25 arasında olmalıdır.`);
      return;
    }

    const parsedSites = sitelerText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    configLockRef.current = true;
    setIsSubmittingConfig(true);
    try {
      const cleanSabitBloklar = sanitizeRecurringFixedSlots(sabitBloklar);
      await onSaveAvailabilityAndGenerate(
        {
          musaitGunler,
          baslangicSaati,
          bitisSaati,
          dersler: validSubjects,
          dikkatDagiticiSiteler:
            parsedSites.length > 0 ? parsedSites : DEFAULT_AVAILABILITY.dikkatDagiticiSiteler,
          peakEnergySlot,
          sabitBloklar: cleanSabitBloklar,
        },
        smartBalance
      );
      setShowPlanConfigDrawer(false);
    } catch (err) {
      setPlanConfigError(
        err instanceof Error ? err.message : 'Haftalık program oluşturulamadı.'
      );
    } finally {
      configLockRef.current = false;
      setIsSubmittingConfig(false);
    }
  };

  const todayKey = toDayKey(new Date().toISOString());

  const overdueBlocks = useMemo(() => {
    const nowMs = Date.now();
    return blocks.filter(
      (b) =>
        b.durum === 'atlandi' ||
        (b.durum === 'bekliyor' && new Date(b.baslangicZamani).getTime() < nowMs - 30 * 60 * 1000)
    );
  }, [blocks]);

  const restStatus = useMemo(
    () => getRemainingWeeklyRestDays(academicState.restDayState),
    [academicState.restDayState]
  );

  const streakDays = useMemo(
    () => computeStreakWithFreezes(sessions, academicState.restDayState),
    [academicState.restDayState, sessions]
  );

  const combinedBusyWindows = useMemo(() => {
    const recurring = expandRecurringFixedSlotsToBusyWindows(
      profile.haftalikMusaitlik?.sabitBloklar ?? academicState.recurringFixedSlots
    );
    return [...familyBusyWindows, ...recurring];
  }, [academicState.recurringFixedSlots, familyBusyWindows, profile.haftalikMusaitlik?.sabitBloklar]);

  const busyConflicts = useMemo(
    () => findFamilyBusyConflicts(blocks, combinedBusyWindows),
    [blocks, combinedBusyWindows]
  );

  const showRescueBanner =
    !rescueDismissed && !restStatus.isTodayFrozen && overdueBlocks.length >= 2;

  const showCoachBanner =
    !showRescueBanner &&
    !restStatus.isTodayFrozen &&
    latestCoachLog &&
    latestCoachLog.kullaniciTepkisi === null &&
    (latestCoachLog.tetikleyiciDurum === 'pasif_gun' || analysis.inactiveYesterday);

  const handleOpenRescuePreview = async () => {
    if (overdueBlocks.length < 2) return;
    setPlannerActionError(null);
    setIsLoadingRescue(true);
    try {
      const res = await callRescueWeekAi({
        missedBlocks: overdueBlocks,
        existingBlocks: blocks,
        energyScore: 3,
      });
      setRescueSuggestions(res.rescuedBlocks);
      setRescueSummary(res.summary);
      setRescueSource(res.source);
      setShowRescueModal(true);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Haftayı kurtarma önizlemesi hazırlanamadı.'
      );
    } finally {
      setIsLoadingRescue(false);
    }
  };

  const handleApplyRescue = async (edited: RescuedBlockSuggestion[]) => {
    setPlannerActionError(null);
    setIsApplyingRescue(true);
    try {
      if (onApplyRescueWeek) {
        await onApplyRescueWeek(edited);
      } else if (onBulkAddBlocks) {
        await onBulkAddBlocks(
          edited.map((s) => ({
            dersAdi: s.dersAdi,
            konuNotu: `[Kurtarma] ${s.konuNotu}`,
            baslangicZamani: s.newStartIso,
            sureDk: s.durationMin,
            molaDk: 5,
          }))
        );
      }
      setShowRescueModal(false);
      setRescueDismissed(true);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Hafta kurtarma planı uygulanamadı.'
      );
    } finally {
      setIsApplyingRescue(false);
    }
  };

  const filteredBlocks = useMemo(() => {
    const sorted = [...blocks].sort(
      (a, b) =>
        new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );
    if (filter === 'today') {
      return sorted.filter((b) => toDayKey(b.baslangicZamani) === todayKey);
    }
    return sorted;
  }, [blocks, filter, todayKey]);

  const completedBlocksCount = useMemo(
    () => blocks.filter((b) => b.durum === 'tamamlandi').length,
    [blocks]
  );

  const curriculumProgress = useMemo(() => {
    const track = getCurriculumCatalogForProfile(profile.sinifDuzeyi, profile.hedefSinav);
    return computeCurriculumProgress(track.topics, academicState.curriculumStatus);
  }, [academicState.curriculumStatus, profile.hedefSinav, profile.sinifDuzeyi]);

  const subjectWeeklyBalance = useMemo(
    () =>
      computeSubjectWeeklyBalance({
        blocks,
        sessions,
        subjectTargets:
          profile.haftalikMusaitlik?.dersler?.length
            ? profile.haftalikMusaitlik.dersler
            : DEFAULT_AVAILABILITY.dersler,
      }),
    [blocks, sessions, profile.haftalikMusaitlik]
  );

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { label: string; items: StudyBlock[] }>();
    for (const block of filteredBlocks) {
      const dt = new Date(block.baslangicZamani);
      if (Number.isNaN(dt.getTime())) continue;
      const key = toDayKey(block.baslangicZamani);
      const label = WEEKDAY_FORMATTER.format(dt);
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(block);
      } else {
        groups.set(key, { label: key === todayKey ? `Bugün · ${label}` : label, items: [block] });
      }
    }
    return Array.from(groups.entries());
  }, [filteredBlocks, todayKey]);

  const weekDropDays = useMemo(() => {
    const base = new Date();
    const mondayOffset = (base.getDay() + 6) % 7;
    const monday = new Date(base);
    monday.setDate(base.getDate() - mondayOffset);
    monday.setHours(0, 0, 0, 0);
    const shortFmt = new Intl.DateTimeFormat('tr-TR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const daysMap = new Map<string, { key: string; shortLabel: string; count: number }>();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = toDayKey(d.toISOString());
      daysMap.set(key, {
        key,
        shortLabel: shortFmt.format(d),
        count: 0,
      });
    }
    for (const blk of blocks) {
      const key = toDayKey(blk.baslangicZamani);
      const existing = daysMap.get(key);
      if (existing) {
        existing.count += 1;
      }
    }
    return Array.from(daysMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [blocks]);

  const manualOverlapWarning = useMemo(() => {
    if (!isValidYmdDate(manualDate) || !/^\d{2}:\d{2}$/.test(saat)) return null;
    const [yyyy, mm, dd] = manualDate.split('-').map(Number);
    const [hh, min] = saat.split(':').map(Number);
    const durMin = Math.max(15, Number(sureDk) || 50);
    const candDate = new Date(yyyy, mm - 1, dd, hh, min, 0, 0);
    const candStart = candDate.getTime();
    const candEnd = candStart + durMin * 60000;
    const fixedOverlap = checkTimestampOverlapsFixedWindows({
      startIso: candDate.toISOString(),
      durationMin: durMin,
      recurringSlots:
        profile.haftalikMusaitlik?.sabitBloklar ?? academicState.recurringFixedSlots,
      familyBusyWindows,
    });
    if (fixedOverlap) {
      return `Seçilen saat (${saat}), kilitli program (${fixedOverlap.label} · ${fixedOverlap.rangeLabel}) ile çakışıyor; dilersen farklı bir saat seçebilirsin.`;
    }
    const overlapping = blocks.find((b) => {
      if (b.durum === 'atlandi' || b.durum === 'kurtarildi') return false;
      const startMs = new Date(b.baslangicZamani).getTime();
      const endMs = startMs + Math.max(15, b.sureDk || 45) * 60000;
      return candStart < endMs && candEnd > startMs;
    });
    if (!overlapping) return null;
    return `Seçilen saat (${saat}), "${overlapping.dersAdi}" bloğu ile çakışıyor; dilersen saati veya günü değiştirebilirsin.`;
  }, [
    academicState.recurringFixedSlots,
    blocks,
    familyBusyWindows,
    manualDate,
    profile.haftalikMusaitlik?.sabitBloklar,
    saat,
    sureDk,
  ]);

  const weeklyReportMetrics = useMemo(
    () =>
      computeStudentWeeklyReportMetrics({
        studentName: profile.adSoyad,
        sinifDuzeyi: profile.sinifDuzeyi,
        hedefSinav: profile.hedefSinav,
        gunlukHedefDk: profile.gunlukHedefDk,
        weeklyGoalOverrideDk: goalContract?.haftalikOdakHedefDk ?? null,
        blocks,
        sessions,
        academicState,
      }),
    [academicState, blocks, goalContract?.haftalikOdakHedefDk, profile, sessions]
  );

  const handleMoveBlockToDay = async (blockId: number, targetDayKey: string) => {
    if (!onUpdateBlock || movingBlockId !== null) return;
    const targetBlock = blocks.find((b) => b.blockId === blockId);
    if (!targetBlock || targetBlock.durum === 'tamamlandi') return;
    const currentDayKey = toDayKey(targetBlock.baslangicZamani);
    if (currentDayKey === targetDayKey) {
      setDraggingBlockId(null);
      setDragOverDayKey(null);
      return;
    }
    const [yyyy, mm, dd] = targetDayKey.split('-').map(Number);
    if (!Number.isFinite(yyyy) || !Number.isFinite(mm) || !Number.isFinite(dd)) return;
    const nextDt = new Date(targetBlock.baslangicZamani);
    if (Number.isNaN(nextDt.getTime())) return;
    nextDt.setFullYear(yyyy, mm - 1, dd);

    setPlannerActionError(null);
    setMoveStatusNotice(null);
    setMovingBlockId(blockId);
    setDraggingBlockId(null);
    setDragOverDayKey(null);
    try {
      await onUpdateBlock(blockId, {
        baslangicZamani: nextDt.toISOString(),
      });
      const label = new Intl.DateTimeFormat('tr-TR', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }).format(nextDt);
      setMoveStatusNotice(`"${targetBlock.dersAdi}" bloğu ${label} gününe taşındı.`);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Çalışma bloğu taşınamadı.'
      );
    } finally {
      setMovingBlockId(null);
    }
  };

  const handlePrintStudentReport = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.body.classList.add('tc-printing-student-report');
    const cleanup = () => {
      document.body.classList.remove('tc-printing-student-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const handleDownloadStudentReportHtml = () => {
    const html = buildStudentWeeklyProgressReportHtml(weeklyReportMetrics);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `timecoach-haftalik-karne-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (addBlockLockRef.current || isSubmittingBlock) return;
    setFormError(null);

    if (!dersAdi.trim()) {
      setFormError('Lütfen bir ders adı girin.');
      return;
    }
    const durationNum = Number(sureDk);
    if (!Number.isFinite(durationNum) || durationNum < 15 || durationNum > 120) {
      setFormError('Çalışma süresi 15 ile 120 dakika arasında olmalıdır.');
      return;
    }

    if (!isValidYmdDate(manualDate)) {
      setFormError('Lütfen geçerli bir tarih seçin.');
      return;
    }

    const [yyyy, mm, dd] = manualDate.split('-').map(Number);
    const [hh, min] = saat.split(':').map(Number);
    const dt = new Date(yyyy, mm - 1, dd, Number.isFinite(hh) ? hh : 17, Number.isFinite(min) ? min : 0, 0, 0);

    addBlockLockRef.current = true;
    setIsSubmittingBlock(true);
    try {
      await onAddBlock({
        dersAdi: dersAdi.trim(),
        konuNotu: konuNotu.trim() || 'Planlı bireysel çalışma',
        baslangicZamani: dt.toISOString(),
        sureDk: Math.round(durationNum),
        molaDk: recommendedMolaDk ?? (profile.molaSuresiDk || 10),
      });

      setKonuNotu('');
      setRecommendedMolaDk(null);
      setShowAddForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Çalışma bloğu eklenemedi.'
      );
    } finally {
      addBlockLockRef.current = false;
      setIsSubmittingBlock(false);
    }
  };

  const openEditModal = (block: StudyBlock) => {
    const dt = new Date(block.baslangicZamani);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    setEditingBlock(block);
    setEditDersAdi(block.dersAdi);
    setEditKonuNotu(block.konuNotu ?? '');
    setEditSaat(`${hh}:${mm}`);
    setEditSureDk(block.sureDk);
    setEditError(null);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingBlock || !onUpdateBlock || editLockRef.current || isSavingEdit) return;
    setEditError(null);

    if (!editDersAdi.trim()) {
      setEditError('Lütfen ders adını boş bırakmayın.');
      return;
    }
    const durationNum = Number(editSureDk);
    if (!Number.isFinite(durationNum) || durationNum < 15 || durationNum > 120) {
      setEditError('Çalışma süresi 15 ile 120 dakika arasında olmalıdır.');
      return;
    }

    const [hh, mm] = editSaat.split(':').map(Number);
    const dt = new Date(editingBlock.baslangicZamani);
    dt.setHours(Number.isFinite(hh) ? hh : dt.getHours(), Number.isFinite(mm) ? mm : dt.getMinutes(), 0, 0);

    editLockRef.current = true;
    setIsSavingEdit(true);
    try {
      await onUpdateBlock(editingBlock.blockId, {
        dersAdi: editDersAdi.trim(),
        konuNotu: editKonuNotu.trim() || 'Planlı bireysel çalışma',
        baslangicZamani: dt.toISOString(),
        sureDk: Math.round(durationNum),
      });
      setEditingBlock(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Çalışma bloğu güncellenemedi.'
      );
    } finally {
      editLockRef.current = false;
      setIsSavingEdit(false);
    }
  };

  const handleDeleteBlockSafe = async (blockId: number) => {
    if (deleteBlockLockRef.current || deletingBlockId !== null) return;
    setPlannerActionError(null);
    deleteBlockLockRef.current = true;
    setDeletingBlockId(blockId);
    try {
      await onDeleteBlock(blockId);
      setPendingDeleteBlock(null);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Çalışma bloğu silinemedi.'
      );
    } finally {
      deleteBlockLockRef.current = false;
      setDeletingBlockId(null);
    }
  };

  const handleAcceptCoachAndStart = async () => {
    if (!latestCoachLog || coachLockRef.current || isRespondingCoach) return;
    setPlannerActionError(null);
    coachLockRef.current = true;
    setIsRespondingCoach(true);
    try {
      const created = await onRespondCoach(latestCoachLog.logId, 'kabul_etti');
      if (created) {
        onStartFocus(created);
      }
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'AI Koç önerisi başlatılamadı.'
      );
    } finally {
      coachLockRef.current = false;
      setIsRespondingCoach(false);
    }
  };

  const handleDeferCoachSafe = async () => {
    if (!latestCoachLog || coachLockRef.current || isRespondingCoach) return;
    setPlannerActionError(null);
    coachLockRef.current = true;
    setIsRespondingCoach(true);
    try {
      await onRespondCoach(latestCoachLog.logId, 'ertele');
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Öneri ertelenemedi.'
      );
    } finally {
      coachLockRef.current = false;
      setIsRespondingCoach(false);
    }
  };

  const examCountdown = useMemo(
    () => getUpcomingExamsWithCountdown(academicState.examEvents, profile.hedefSinav),
    [academicState.examEvents, profile.hedefSinav]
  );
  const dueMistakesCount = useMemo(
    () => academicState.mistakeCards.filter((c) => isMistakeReviewDue(c)).length,
    [academicState.mistakeCards]
  );
  const smartSignals = useMemo(
    () => buildSmartBoostFromAcademicState(academicState),
    [academicState]
  );

  const autopilotPreview = useMemo(
    () =>
      buildAutopilotRebalancePlan({
        blocks,
        sessions,
        academicState,
        availability: profile.haftalikMusaitlik,
      }),
    [academicState, blocks, profile.haftalikMusaitlik, sessions]
  );

  const idealBlockRecommendation = useMemo(
    () =>
      recommendIdealBlockForSubject({
        dersAdi,
        sessions,
        blocks,
        profile,
      }),
    [blocks, dersAdi, profile, sessions]
  );

  const handleApplyAutopilot = async (slots: AutopilotPlanSlot[]) => {
    if (!onApplyAutopilotPlan || autopilotLockRef.current || isApplyingAutopilot) return;
    setPlannerActionError(null);
    autopilotLockRef.current = true;
    setIsApplyingAutopilot(true);
    try {
      await onApplyAutopilotPlan(
        slots.map((s) => ({
          dersAdi: s.dersAdi,
          konuNotu: s.konuNotu,
          baslangicZamani: s.baslangicZamani,
          sureDk: s.sureDk,
          molaDk: s.molaDk,
        }))
      );
      setShowAutopilotModal(false);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Otopilot planı uygulanamadı.'
      );
    } finally {
      autopilotLockRef.current = false;
      setIsApplyingAutopilot(false);
    }
  };

  const handleDownloadPrintableSchedule = () => {
    const html = buildPrintableScheduleHtml({
      studentName: profile.adSoyad,
      sinifDuzeyi: profile.sinifDuzeyi,
      hedefSinav: profile.hedefSinav,
      blocks,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `timecoach-haftalik-program-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadIcsSchedule = () => {
    const ics = createWeeklyScheduleIcsContent({
      blocks,
      exams: academicState?.examEvents,
      studentName: profile.adSoyad,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `timecoach-program-${toYmdLocal(new Date())}.ics`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setMoveStatusNotice('Program ve sınav takvimi (.ics) indirildi; Google/Apple/Outlook takvimine aktarabilirsin.');
  };

  const handleOptimizeForEnergy = async () => {
    if (!onUpdateBlock || isOptimizingEnergy) return;
    setPlannerActionError(null);
    setMoveStatusNotice(null);
    setIsOptimizingEnergy(true);
    try {
      const avail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
      const plan = optimizeBlocksForEnergyWindow({
        blocks,
        availability: {
          ...avail,
          peakEnergySlot,
        },
        presetId: peakEnergySlot,
      });
      for (const ch of plan.updates) {
        await onUpdateBlock(ch.blockId, {
          baslangicZamani: ch.newIso,
        });
      }
      setMoveStatusNotice(plan.summary);
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Enerji-saati optimizasyonu uygulanamadı.'
      );
    } finally {
      setIsOptimizingEnergy(false);
    }
  };

  const handleRespondToJointGoal = async (accept: boolean) => {
    if (!goalContract || !onSaveGoalContract || isRespondingGoal) return;
    setPlannerActionError(null);
    setMoveStatusNotice(null);
    setIsRespondingGoal(true);
    try {
      const payload = buildStudentGoalResponsePatch({
        current: goalContract,
        accept,
        adjustedMinutes: accept ? goalContract.haftalikOdakHedefDk : goalAdjustMins,
        studentNote: goalStudentNote,
      });
      await onSaveGoalContract(payload);
      setShowGoalAdjust(false);
      setMoveStatusNotice(
        accept
          ? `Ortak haftalık hedef (${payload.haftalikOdakHedefDk} dk) onaylandı!`
          : `Haftalık hedef ${payload.haftalikOdakHedefDk} dk olarak güncellendi ve onaylandı.`
      );
    } catch (err) {
      setPlannerActionError(
        err instanceof Error ? err.message : 'Ortak hedef yanıtı kaydedilemedi.'
      );
    } finally {
      setIsRespondingGoal(false);
    }
  };

  const handleAddSchoolExam = (e: FormEvent) => {
    e.preventDefault();
    setExamFormError(null);
    if (!newExamTitle.trim()) {
      setExamFormError('Lütfen sınav veya yazılı başlığını girin.');
      return;
    }
    if (!isValidYmdDate(newExamDate)) {
      setExamFormError('Lütfen geçerli bir sınav tarihi seçin.');
      return;
    }
    onAddExamEvent({
      baslik: newExamTitle.trim(),
      dersAdi: newExamSubject.trim() || 'Genel',
      tarih: newExamDate,
      tur: newExamType,
    });
    setNewExamTitle('');
    setShowExamForm(false);
  };

  const handleQuickSubjectBlock = async (
    subject: string,
    topicNote?: string
  ): Promise<boolean> => {
    if (addBlockLockRef.current || isSubmittingBlock) return false;
    addBlockLockRef.current = true;
    setIsSubmittingBlock(true);
    setSubjectBalanceError(null);
    try {
      const sure = profile.oturumSuresiDk || 50;
      const target =
        familyBusyWindows.length > 0
          ? pickSlotAvoidingFamilyWindows({
              existingBlocks: blocks,
              busyWindows: familyBusyWindows,
              durationDk: sure,
              minDayOffset: 0,
              preferredHour: 17,
            })
          : pickNextOpenStudySlot({
              existingBlocks: blocks,
              durationDk: sure,
              dayOffset: 0,
              preferredStartHour: 17,
            });
      await onAddBlock({
        dersAdi: subject,
        konuNotu: topicNote ?? `${subject} konu ve soru tekrarı`,
        baslangicZamani: target.toISOString(),
        sureDk: sure,
        molaDk: profile.molaSuresiDk || 10,
      });
      setActiveStatusDetail(null);
      return true;
    } catch (err) {
      setSubjectBalanceError(
        err instanceof Error ? err.message : `${subject} bloğu eklenemedi.`
      );
      return false;
    } finally {
      addBlockLockRef.current = false;
      setIsSubmittingBlock(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Başlık ve cam kapsül aksiyon çubuğu (Referans video ile 1:1 hizalama) */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
              {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Programım
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Haftalık Çalışma Programı
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <GlassSegmentedControl<PlannerCategoryTab>
              ariaLabel="Programım kategorileri"
              roleMode="tablist"
              size="sm"
              value={plannerTab}
              onChange={setPlannerTab}
              options={[
                { id: 'plan', label: 'Günlük & Haftalık Plan' },
                { id: 'tools', label: 'Tempo & Alışkanlıklar' },
              ]}
            />
            <button
              type="button"
              data-testid="simple-ui-toggle"
              aria-pressed={simpleMode}
              onClick={() => {
                const next = !simpleMode;
                setSimpleMode(next);
                saveSimpleUiMode(profile.uid, next);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                simpleMode
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-slate-300 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200'
              }`}
            >
              {simpleMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {simpleMode ? 'Sade Mod Açık' : 'Sade Mod'}
            </button>
          </div>
        </div>
        {!simpleMode && <StudentHomePeaceStrip studentKey={String(profile.id || profile.uid)} />}

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <div ref={exportMenuRef} className="relative">
            <GlassActionButton
              variant="secondary"
              size="md"
              aria-expanded={showExportMenu}
              aria-haspopup="menu"
              onClick={() => setShowExportMenu((v) => !v)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Dışa Aktar
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showExportMenu ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </GlassActionButton>
            <AnimatePresence>
              {showExportMenu && (
                <motion.div
                  role="menu"
                  aria-label="Program dışa aktarma seçenekleri"
                  initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
                  transition={GLASS_SPRING}
                  className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] absolute left-0 z-30 mt-2 w-60 rounded-2xl p-1.5 shadow-2xl"
                >
                  <GlassInteractiveButton
                    role="menuitem"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowWeeklyReportModal(true);
                    }}
                    contentClassName="relative z-10 flex w-full items-center gap-2"
                    className="flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                  >
                    <FileText className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    Haftalık İlerleme Karnesi (PDF)
                  </GlassInteractiveButton>
                  <GlassInteractiveButton
                    role="menuitem"
                    data-testid="export-ics-btn"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleDownloadIcsSchedule();
                    }}
                    contentClassName="relative z-10 flex w-full items-center gap-2"
                    className="flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                  >
                    <CalendarClock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    Takvime Aktar (.ics)
                  </GlassInteractiveButton>
                  <GlassInteractiveButton
                    role="menuitem"
                    data-testid="print-wall-plan-btn"
                    onClick={() => {
                      setShowExportMenu(false);
                      printWeeklyWallPlan({
                        studentName: profile.adSoyad,
                        targetExam: profile.hedefSinav,
                        blocks,
                        exams: academicState?.examEvents ?? [],
                      });
                    }}
                    contentClassName="relative z-10 flex w-full items-center gap-2"
                    className="flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                  >
                    <Printer className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    Duvar Planı (A4 Yatay)
                  </GlassInteractiveButton>
                  <GlassInteractiveButton
                    role="menuitem"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleDownloadPrintableSchedule();
                    }}
                    contentClassName="relative z-10 flex w-full items-center gap-2"
                    className="flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                  >
                    <Download className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    Programı İndir (HTML)
                  </GlassInteractiveButton>
                  <GlassInteractiveButton
                    role="menuitem"
                    onClick={() => {
                      setShowExportMenu(false);
                      window.print();
                    }}
                    contentClassName="relative z-10 flex w-full items-center gap-2"
                    className="flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                  >
                    <Printer className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    Yazdır
                  </GlassInteractiveButton>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <GlassActionButton
            variant="secondary"
            size="md"
            data-testid="open-weekly-report-btn"
            onClick={() => setShowWeeklyReportModal(true)}
          >
            <FileText className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            İlerleme Karnesi (PDF)
          </GlassActionButton>

          {/* Tek Bildirim Zili Açılır Menüsü (Hatırlatıcıları Aç + Hatırlatmayı Önizle) */}
          {(onToggleReminders || nudgePreview) && (
            <div ref={reminderMenuRef} className="relative">
              <GlassActionButton
                variant={remindersEnabled ? 'emerald' : 'secondary'}
                iconOnly={reminderAlertsCount === 0}
                size="md"
                aria-expanded={showReminderMenu}
                aria-haspopup="dialog"
                aria-label="Bildirimler ve Hatırlatıcılar"
                onClick={() => setShowReminderMenu((v) => !v)}
              >
                {remindersEnabled ? (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <BellOff className="h-4 w-4" aria-hidden="true" />
                )}
                {reminderAlertsCount > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold">
                    {reminderAlertsCount}
                  </span>
                )}
              </GlassActionButton>

              <AnimatePresence>
                {showReminderMenu && (
                  <motion.div
                    role="dialog"
                    aria-label="Akıllı Bildirimler ve Hatırlatıcılar"
                    initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
                    transition={GLASS_SPRING}
                    className="tc-glass-panel fixed left-3 right-3 top-28 sm:absolute sm:left-0 sm:right-auto sm:top-12 sm:w-80 z-40 rounded-2xl p-4 shadow-2xl space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-sky-500/15">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Akıllı Hatırlatıcılar
                      </p>
                      <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                        {reminderAlertsCount > 0 ? `${reminderAlertsCount} Bekleyen` : 'Güncel'}
                      </span>
                    </div>

                    {nudgePreview && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs space-y-2 dark:border-sky-500/15 dark:bg-[#040a14]">
                        <p className="font-semibold text-sky-800 dark:text-sky-300">
                          15 Dk Öncesi Akıllı Hatırlatma
                        </p>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {nudgePreview.body}
                        </p>
                        {onSendSampleNudge && (
                          <GlassActionButton
                            variant="secondary"
                            size="sm"
                            fullWidth
                            onClick={() => {
                              void onSendSampleNudge()
                                .then((res) => {
                                  setReminderNotice(res.message);
                                })
                                .catch(() => {
                                  setReminderNotice('Önizleme bildirimi gönderilemedi.');
                                });
                            }}
                          >
                            Hatırlatmayı Önizle
                          </GlassActionButton>
                        )}
                      </div>
                    )}

                    {onToggleReminders && (
                      <div className="space-y-2">
                        <GlassActionButton
                          variant={remindersEnabled ? 'emerald' : 'primary'}
                          size="md"
                          fullWidth
                          onClick={() => {
                            setReminderNotice(null);
                            if (!remindersEnabled && remindersSupported && reminderPermission === 'default') {
                              setShowReminderExplain((v) => !v);
                              return;
                            }
                            void onToggleReminders()
                              .then((res) => {
                                if (!res.ok && res.reason) {
                                  setReminderNotice(res.reason);
                                }
                              })
                              .catch(() => {
                                setReminderNotice('Bildirim ayarı güncellenemedi.');
                              });
                          }}
                        >
                          {remindersEnabled ? (
                            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {remindersEnabled ? 'Hatırlatıcılar Açık (Kapat)' : 'Hatırlatıcıları Aç'}
                        </GlassActionButton>

                        {showReminderExplain && !remindersEnabled && (
                          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 text-xs space-y-2 dark:border-sky-500/35 dark:bg-sky-950/25">
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              Tarayıcı izni verdiğinde çalışma bloğundan 15 dakika önce nazik hatırlatma alırsın.
                            </p>
                            <div className="flex justify-end gap-2">
                              <GlassActionButton
                                variant="secondary"
                                size="xs"
                                onClick={() => setShowReminderExplain(false)}
                              >
                                Vazgeç
                              </GlassActionButton>
                              <GlassActionButton
                                variant="primary"
                                size="xs"
                                onClick={() => {
                                  setShowReminderExplain(false);
                                  void onToggleReminders()
                                    .then((res) => {
                                      if (!res.ok && res.reason) {
                                        setReminderNotice(res.reason);
                                      }
                                    })
                                    .catch(() => {
                                      setReminderNotice('Bildirim izni alınamadı.');
                                    });
                                }}
                              >
                                İzin Ver ve Aç
                              </GlassActionButton>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {reminderNotice && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300" role="status">
                        {reminderNotice}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <GlassActionButton
            variant="secondary"
            size="md"
            aria-expanded={showAddForm}
            onClick={() => setShowAddForm((v) => !v)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tek Blok Ekle
          </GlassActionButton>

          <GlassActionButton
            variant="secondary"
            size="md"
            data-testid="open-zen-today-btn"
            onClick={() => setShowZenToday(true)}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Sadece Bugün
          </GlassActionButton>

          <GlassActionButton
            variant="sky"
            size="md"
            onClick={() => setShowExamScannerModal(true)}
          >
            <ScanLine className="h-4 w-4" aria-hidden="true" />
            Takvim Tara (PDF/Foto)
          </GlassActionButton>

          {onOpenSmartOnboarding && (
            <GlassActionButton
              variant="sky"
              size="md"
              data-testid="open-smart-onboarding-btn"
              onClick={onOpenSmartOnboarding}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              60 Sn Kurulum
            </GlassActionButton>
          )}

          <GlassActionButton
            variant="primary"
            size="md"
            aria-expanded={showPlanConfigDrawer}
            onClick={() => setShowPlanConfigDrawer(true)}
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Haftalık Program Oluştur
          </GlassActionButton>
        </div>
      </header>

      {/* Bugün Tek Odak Kahraman Kartı */}
      {plannerTab === 'plan' && (() => {
        const primary = pickTodayPrimaryFocusBlock(blocks);
        return (
          <section
            data-testid="today-single-focus-hero"
            aria-label="Bugün Tek Odak"
            className="rounded-3xl border border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-indigo-50/70 p-4 sm:p-5 shadow-xs dark:border-sky-800/60 dark:from-sky-950/40 dark:via-slate-900/90 dark:to-indigo-950/35 print:hidden"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-800 dark:text-sky-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{primary.isToday ? 'Bugün Tek Odak' : 'Sıradaki Odak Bloğu'}</span>
                  <span className="rounded-lg bg-sky-600/10 px-2 py-0.5 font-mono-tabular text-[11px] text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
                    {primary.pendingCountToday > 0
                      ? `Bugün ${primary.pendingCountToday} bekleyen`
                      : `${primary.totalPendingCount} planlı blok`}
                  </span>
                </div>
                {primary.block ? (
                  <p className="mt-1 text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    {primary.block.dersAdi} · {formatTime24h(primary.block.baslangicZamani)} ({primary.block.sureDk} dk)
                    {primary.block.konuNotu ? (
                      <span className="font-normal text-slate-600 dark:text-slate-300">
                        {' '}
                        — {primary.block.konuNotu}
                      </span>
                    ) : null}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Bugünkü tüm çalışma bloklarını tamamladın veya henüz blok eklemedin.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {primary.block ? (
                  <GlassActionButton
                    variant="primary"
                    size="md"
                    onClick={() => onStartFocus(primary.block!)}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Hemen Odaklan
                  </GlassActionButton>
                ) : (
                  <GlassActionButton
                    variant="primary"
                    size="md"
                    onClick={() => setShowAddForm(true)}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tek Blok Ekle
                  </GlassActionButton>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {plannerTab === 'plan' && (
        <>
          {/* Cam Özet Durum Kartı (Durum şeridi + aktif bölüm kapsülü) */}
          <section
            role="region"
            aria-label="Özet durum şeridi"
            className="tc-glass-summary-card rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 print:hidden"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <GlassInteractiveButton
                onClick={() => setActiveStatusDetail('blocks')}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg px-2 py-1 font-mono-tabular font-semibold text-slate-900 hover:bg-sky-50 hover:text-sky-700 dark:text-white dark:hover:bg-sky-950/40 dark:hover:text-sky-300 min-h-[28px]"
              >
                {completedBlocksCount}/{blocks.length} Blok Tamamlandı
              </GlassInteractiveButton>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
              <GlassInteractiveButton
                onClick={() => setActiveStatusDetail('focus')}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg px-2 py-1 font-mono-tabular font-semibold text-slate-900 hover:bg-sky-50 hover:text-sky-700 dark:text-white dark:hover:bg-sky-950/40 dark:hover:text-sky-300 min-h-[28px]"
              >
                {analysis.totalFocusedMinutes}/{profile.gunlukHedefDk} dk Odak
              </GlassInteractiveButton>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
              <GlassInteractiveButton
                onClick={() => setActiveStatusDetail('curriculum')}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg px-2 py-1 font-mono-tabular font-semibold text-slate-900 hover:bg-sky-50 hover:text-sky-700 dark:text-white dark:hover:bg-sky-950/40 dark:hover:text-sky-300 min-h-[28px]"
              >
                %{curriculumProgress.completionPct} Müfredat
              </GlassInteractiveButton>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
              <GlassInteractiveButton
                onClick={() => setActiveStatusDetail('distraction')}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg px-2 py-1 font-mono-tabular font-semibold text-slate-900 hover:bg-sky-50 hover:text-sky-700 dark:text-white dark:hover:bg-sky-950/40 dark:hover:text-sky-300 min-h-[28px]"
              >
                {analysis.totalDistractionWarnings} Dikkat Uyarısı
              </GlassInteractiveButton>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
              <GlassInteractiveButton
                onClick={() => setActiveStatusDetail('exams')}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg px-2 py-1 font-mono-tabular font-semibold text-slate-900 hover:bg-sky-50 hover:text-sky-700 dark:text-white dark:hover:bg-sky-950/40 dark:hover:text-sky-300 min-h-[28px]"
              >
                {examCountdown.items.length} Sınav Takvimi
              </GlassInteractiveButton>
            </div>
          </section>

      {/* Kompakt Ders Hedef Dengesi Şeridi (Sade mod kapalıyken veya eksik ders varsa) */}
      {!simpleMode && subjectWeeklyBalance.items.length > 0 && (
        <section
          aria-label="Haftalık ders hedef dengesi"
          data-testid="subject-weekly-balance-panel"
          className="tc-glass-panel rounded-2xl px-4 py-3 sm:px-5 space-y-3 print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Target className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span className="font-semibold text-slate-900 dark:text-white">
                Ders Hedef Dengesi
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                {subjectWeeklyBalance.underTargetCount > 0
                  ? `${subjectWeeklyBalance.underTargetCount} ders haftalık saat hedefinin altında`
                  : 'Tüm dersler haftalık hedef dengesinde'}
              </span>
            </div>

            <GlassActionButton
              variant="secondary"
              size="xs"
              aria-expanded={showSubjectBalance}
              onClick={() => setShowSubjectBalance((v) => !v)}
            >
              {showSubjectBalance ? 'Gizle' : 'Ders Dengesini Gör'}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showSubjectBalance ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </GlassActionButton>
          </div>

          {showSubjectBalance && (
            <div className="space-y-3 border-t border-slate-200/80 pt-3 dark:border-sky-500/15">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {subjectWeeklyBalance.items.map((item) => {
                  const statusText =
                    item.status === 'tamamlandi'
                      ? 'Tamamlandı'
                      : item.status === 'planli'
                      ? 'Planlandı'
                      : `${Math.round((item.remainingMinutes / 60) * 10) / 10} sa eksik`;
                  return (
                    <div
                      key={item.dersAdi}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.dersAdi}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={`font-mono-tabular text-[11px] font-semibold ${
                              item.status === 'tamamlandi'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : item.status === 'planli'
                                ? 'text-sky-700 dark:text-sky-300'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {statusText}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                          {item.totalScheduledMinutes}/{item.targetMinutes} dk
                        </span>
                      </div>

                      <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-sky-300 dark:bg-sky-800/80 transition-all"
                          style={{ width: `${item.scheduledPct}%` }}
                        />
                        <div
                          className="relative h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                          style={{ width: `${item.completionPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono-tabular">
                          Tamamlanan: {item.completedMinutes} dk · Planlı: {item.plannedMinutes} dk
                        </span>
                        {item.status === 'eksik' && (
                          <GlassInteractiveButton
                            disabled={isSubmittingBlock}
                            onClick={() => {
                              setSubjectBalanceNotice(null);
                              setSubjectBalanceError(null);
                              void handleQuickSubjectBlock(
                                item.dersAdi,
                                `Haftalık Ders Hedefi Dengeleme (${item.dersAdi})`
                              ).then((ok) => {
                                if (ok) {
                                  setSubjectBalanceNotice(
                                    `${item.dersAdi} için ${profile.oturumSuresiDk || 50} dk çalışma bloğu programına eklendi.`
                                  );
                                }
                              });
                            }}
                            contentClassName="relative z-10 inline-flex items-center gap-1"
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-950/50 min-h-[28px]"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            Blok Planla
                          </GlassInteractiveButton>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {subjectBalanceError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-700 dark:text-red-400"
                >
                  {subjectBalanceError}
                </p>
              )}

              {subjectBalanceNotice && (
                <p
                  role="status"
                  className="text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                >
                  {subjectBalanceNotice}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {showRescueBanner && (
        <RescueWeekBanner
          overdueBlocks={overdueBlocks}
          energyScore={3}
          isLoading={isLoadingRescue}
          onOpenRescuePreview={() => void handleOpenRescuePreview()}
          onDismiss={() => setRescueDismissed(true)}
        />
      )}

      {/* Pasif gün tespit edildiğinde empatik AI Koç bildirimi */}
      {showCoachBanner && latestCoachLog && (
        <section
          aria-label="AI Koç önerisi"
          className="tc-glass-panel rounded-2xl p-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                AI Koç · Nazik Hatırlatma
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {latestCoachLog.uretilenMesaj}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <GlassActionButton
                variant="primary"
                size="md"
                disabled={isRespondingCoach}
                onClick={() => void handleAcceptCoachAndStart()}
              >
                {isRespondingCoach && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {latestCoachLog.onerilenSureDk ?? 25} dk Hafif Tekrara Başla
              </GlassActionButton>
              <GlassActionButton
                variant="secondary"
                size="md"
                disabled={isRespondingCoach}
                onClick={() => void handleDeferCoachSafe()}
              >
                Daha Sonra
              </GlassActionButton>
              <GlassActionButton
                variant="sky"
                size="md"
                onClick={onOpenCoachTab}
              >
                Analizi Gör
              </GlassActionButton>
            </div>
          </div>
        </section>
      )}

      {/* Bugün / Tüm Hafta cam kapsül geçiş anahtarı (@image ile 1:1) + AI Otopilot */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <GlassSegmentedControl<FilterMode>
          roleMode="group"
          ariaLabel="Blok görünüm filtresi"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'today', label: 'Bugün' },
            { id: 'week', label: 'Tüm Hafta' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {onUpdateBlock && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="energy-window-select" className="sr-only">
                En dinç enerji penceresi
              </label>
              <select
                id="energy-window-select"
                aria-label="En dinç enerji penceresi"
                value={peakEnergySlot}
                onChange={(e) => setPeakEnergySlot(e.target.value as PeakEnergySlot)}
                className="min-h-[36px] rounded-full border border-slate-300 bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-100"
              >
                {ENERGY_WINDOW_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    Enerji: {preset.shortLabel}
                  </option>
                ))}
              </select>
              <GlassActionButton
                variant="sky"
                size="sm"
                data-testid="optimize-energy-btn"
                disabled={isOptimizingEnergy || blocks.length === 0}
                onClick={() => void handleOptimizeForEnergy()}
              >
                {isOptimizingEnergy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Enerji Saatine Optimize Et
              </GlassActionButton>
            </div>
          )}
          {onApplyAutopilotPlan && (
            <GlassActionButton
              variant="emerald"
              size="sm"
              onClick={() => setShowAutopilotModal(true)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Haftayı Yeniden Dengele (AI Otopilot)
            </GlassActionButton>
          )}
          <p className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-400">
            {filteredBlocks.length} çalışma bloğu
          </p>
        </div>
      </div>

      {/* Ortak Hedef Önerisi — Öğrenci Onay / Uyarlama Kartı */}
      {goalContract && goalContract.veliOnayi && !goalContract.ogrenciOnayi && onSaveGoalContract && (
        <section
          aria-label="Ortak haftalık hedef önerisi"
          data-testid="student-joint-goal-proposal"
          className="tc-glass-panel rounded-2xl border border-amber-300/80 p-5 space-y-3 print:hidden dark:border-amber-500/40"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Ortak Haftalık Hedef Önerisi · Senin Onayını Bekliyor
              </p>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Önerilen Hedef: {goalContract.haftalikOdakHedefDk} dk Odak · {goalContract.haftalikBlokHedef} Blok
                {goalContract.odulHedefi ? ` · Ödül: ${goalContract.odulHedefi}` : ''}
              </h2>
              {goalContract.veliNotu && (
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {goalContract.veliNotu}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <GlassActionButton
                variant="secondary"
                size="sm"
                disabled={isRespondingGoal}
                onClick={() => setShowGoalAdjust((v) => !v)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                {showGoalAdjust ? 'Vazgeç' : 'Hedefi Uyarla'}
              </GlassActionButton>
              <GlassActionButton
                variant="emerald"
                size="sm"
                data-testid="student-accept-goal-btn"
                disabled={isRespondingGoal}
                onClick={() => void handleRespondToJointGoal(true)}
              >
                {isRespondingGoal ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Ortak Hedefi Onayla
              </GlassActionButton>
            </div>
          </div>

          {showGoalAdjust && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:grid-cols-3 sm:items-end dark:border-[#1f2633] dark:bg-[#07090d]">
              <div>
                <label
                  htmlFor="student-goal-adjust-mins"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  Haftalık Dakika Hedefim
                </label>
                <input
                  id="student-goal-adjust-mins"
                  type="number"
                  min={120}
                  max={3000}
                  step={30}
                  value={goalAdjustMins}
                  onChange={(e) => setGoalAdjustMins(Number(e.target.value))}
                  className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="student-goal-adjust-note"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  Notun (Veliye Yansır)
                </label>
                <input
                  id="student-goal-adjust-note"
                  type="text"
                  value={goalStudentNote}
                  onChange={(e) => setGoalStudentNote(e.target.value)}
                  placeholder="Örn: Bu hafta sınav haftası olduğu için 840 dk ideal."
                  className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end">
                <GlassActionButton
                  variant="primary"
                  size="sm"
                  disabled={isRespondingGoal}
                  onClick={() => void handleRespondToJointGoal(false)}
                >
                  Uyarla &amp; Onayla
                </GlassActionButton>
              </div>
            </div>
          )}
        </section>
      )}

      {plannerActionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
        >
          <span>{plannerActionError}</span>
          <button
            type="button"
            onClick={() => setPlannerActionError(null)}
            className="rounded px-2 py-0.5 text-[11px] font-semibold hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            Kapat
          </button>
        </div>
      )}

      {filter === 'week' && onUpdateBlock && (
        <section
          aria-label="Hafta içi günlere sürükle bırak şeridi"
          data-testid="weekly-drop-strip"
          className="tc-glass-panel rounded-2xl p-3.5 space-y-2.5 print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Sürükle &amp; Bırak Haftalık Planlama
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Bekleyen blokları aşağıdaki gün kutularına sürükleyebilir veya &quot;···&quot; menüsünden gününü değiştirebilirsin.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {weekDropDays.map((day) => {
              const isDropTarget = dragOverDayKey === day.key;
              return (
                <div
                  key={day.key}
                  data-testid={`week-drop-day-${day.key}`}
                  data-day-key={day.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverDayKey !== day.key) setDragOverDayKey(day.key);
                  }}
                  onDragLeave={() => {
                    if (dragOverDayKey === day.key) setDragOverDayKey(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const rawId = e.dataTransfer.getData('text/plain');
                    const blockId = Number(rawId || draggingBlockId);
                    if (Number.isFinite(blockId) && blockId > 0) {
                      void handleMoveBlockToDay(blockId, day.key);
                    }
                  }}
                  className={`rounded-xl border px-2.5 py-2 text-center transition-colors ${
                    isDropTarget
                      ? 'border-sky-600 bg-sky-100/80 ring-2 ring-sky-500/40 dark:border-sky-400 dark:bg-sky-950/60'
                      : day.key === todayKey
                      ? 'border-sky-300 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-950/30'
                      : 'border-slate-200 bg-slate-50/70 dark:border-[#1f2633] dark:bg-[#07090d]'
                  }`}
                >
                  <p className="text-[11px] font-semibold capitalize text-slate-900 dark:text-white">
                    {day.shortLabel}
                  </p>
                  <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {day.count} blok
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {moveStatusNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-600/40 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <span>{moveStatusNotice}</span>
          <button
            type="button"
            onClick={() => setMoveStatusNotice(null)}
            className="rounded px-2 py-0.5 text-[11px] hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Çalışma blokları listesi / Cam Boş Durum Kartı */}
        {groupedByDay.length === 0 ? (
          <motion.div
            key={`empty-${filter}`}
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.992 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={GLASS_SPRING}
            className="tc-glass-panel rounded-2xl px-6 py-12 sm:px-10 sm:py-14 text-center"
          >
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Programım ·{' '}
              {filter === 'today'
                ? 'Bugün için planlı çalışma bloğu yok'
                : 'Bu görünümde henüz çalışma bloğu yok'}
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Tek tıkla yeni blok ekleyebilir, tüm haftayı görüntüleyebilir veya yapay zeka destekli otomatik program asistanını kullanabilirsin.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <GlassActionButton
                variant="primary"
                size="md"
                onClick={() => setShowAddForm(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tek Blok Ekle
              </GlassActionButton>
              {filter === 'today' && blocks.length > 0 && (
                <GlassActionButton
                  variant="secondary"
                  size="md"
                  onClick={() => setFilter('week')}
                >
                  Tüm Haftayı Göster ({blocks.length})
                </GlassActionButton>
              )}
              <GlassActionButton
                variant="secondary"
                size="md"
                onClick={onOpenCoachTab}
              >
                <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                AI Koç ile Planla
              </GlassActionButton>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key={`list-${filter}`}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={GLASS_SPRING}
            className="space-y-5"
          >
            {groupedByDay.map(([dayKey, group]) => (
              <section
                key={dayKey}
                data-day-key={dayKey}
                onDragOver={(e) => {
                  if (filter !== 'week' || !onUpdateBlock) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDayKey !== dayKey) setDragOverDayKey(dayKey);
                }}
                onDragLeave={() => {
                  if (dragOverDayKey === dayKey) setDragOverDayKey(null);
                }}
                onDrop={(e) => {
                  if (filter !== 'week' || !onUpdateBlock) return;
                  e.preventDefault();
                  const rawId = e.dataTransfer.getData('text/plain');
                  const blockId = Number(rawId || draggingBlockId);
                  if (Number.isFinite(blockId) && blockId > 0) {
                    void handleMoveBlockToDay(blockId, dayKey);
                  }
                }}
                className={`tc-glass-panel rounded-2xl overflow-hidden transition-shadow ${
                  dragOverDayKey === dayKey ? 'ring-2 ring-sky-500' : ''
                }`}
              >
                <div className="border-b border-slate-200/80 px-5 py-3.5 dark:border-sky-500/15">
                  <h2 className="font-display text-sm font-bold capitalize text-slate-900 dark:text-white">
                    {group.label}
                  </h2>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-sky-500/10">
                  {group.items.map((block) => {
                    const isDone = block.durum === 'tamamlandi';
                    const isMenuOpen = openBlockMenuId === block.blockId;
                    const canDragThisBlock = filter === 'week' && !isDone && Boolean(onUpdateBlock);

                    return (
                      <div
                        key={block.blockId}
                        data-block-id={block.blockId}
                        draggable={canDragThisBlock}
                        onDragStart={(e) => {
                          if (!canDragThisBlock) return;
                          setDraggingBlockId(block.blockId);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(block.blockId));
                        }}
                        onDragEnd={() => {
                          setDraggingBlockId(null);
                          setDragOverDayKey(null);
                        }}
                        className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-slate-50/70 dark:hover:bg-sky-950/20 ${
                          draggingBlockId === block.blockId ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="min-w-0 flex items-start gap-2.5">
                          {canDragThisBlock && (
                            <span
                              title="Farklı bir güne taşımak için sürükle"
                              aria-hidden="true"
                              className="mt-1 hidden sm:inline-flex cursor-grab text-slate-400 hover:text-sky-700 dark:text-slate-500 dark:hover:text-sky-300"
                            >
                              <GripVertical className="h-4 w-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {block.dersAdi}
                            </h3>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {formatTime24h(block.baslangicZamani)} · {block.sureDk} dk
                            </span>
                            {isDone && (
                              <>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Tamamlandı
                                </span>
                              </>
                            )}
                          </div>

                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                            {block.konuNotu || 'Konu çalışması ve soru çözümü'}
                          </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                          {!isDone && (
                            <>
                              <GlassActionButton
                                variant="emerald"
                                size="sm"
                                onClick={() => setMicroStartBlock(block)}
                              >
                                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                                2 Dk ile Başla
                              </GlassActionButton>
                              <GlassActionButton
                                variant="primary"
                                size="sm"
                                onClick={() => onStartFocus(block)}
                              >
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                Odaklan
                              </GlassActionButton>
                            </>
                          )}
                          <div data-block-action-menu className="relative">
                            <GlassActionButton
                              variant="secondary"
                              iconOnly
                              aria-expanded={isMenuOpen}
                              aria-haspopup="menu"
                              aria-label={`${block.dersAdi} blok işlemleri`}
                              onClick={() =>
                                setOpenBlockMenuId((prev) =>
                                  prev === block.blockId ? null : block.blockId
                                )
                              }
                            >
                              {deletingBlockId === block.blockId || movingBlockId === block.blockId ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              )}
                            </GlassActionButton>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                aria-label={`${block.dersAdi} seçenekleri`}
                                className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] absolute right-0 top-11 z-30 w-52 rounded-2xl p-1.5 shadow-2xl space-y-1"
                              >
                                {onUpdateBlock && (
                                  <GlassInteractiveButton
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenBlockMenuId(null);
                                      openEditModal(block);
                                    }}
                                    contentClassName="relative z-10 flex w-full items-center gap-2"
                                    className="flex min-h-[38px] w-full items-center rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/50"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                                    Düzenle
                                  </GlassInteractiveButton>
                                )}
                                {onUpdateBlock && !isDone && (
                                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                                    <label
                                      htmlFor={`move-day-select-${block.blockId}`}
                                      className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400"
                                    >
                                      Günü Değiştir
                                    </label>
                                    <select
                                      id={`move-day-select-${block.blockId}`}
                                      aria-label={`${block.dersAdi} gününü değiştir`}
                                      value={toDayKey(block.baslangicZamani)}
                                      onChange={(e) => {
                                        const nextDay = e.target.value;
                                        setOpenBlockMenuId(null);
                                        void handleMoveBlockToDay(block.blockId, nextDay);
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                                    >
                                      {weekDropDays.map((d) => (
                                        <option key={d.key} value={d.key}>
                                          {d.shortLabel}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                <GlassInteractiveButton
                                  role="menuitem"
                                  disabled={deletingBlockId === block.blockId}
                                  onClick={() => {
                                    setOpenBlockMenuId(null);
                                    setPendingDeleteBlock(block);
                                  }}
                                  contentClassName="relative z-10 flex w-full items-center gap-2"
                                  className="flex min-h-[38px] w-full items-center rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Sil
                                </GlassInteractiveButton>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </motion.div>
        )}

        </>
      )}

      {plannerTab === 'tools' && (
        <div className="space-y-4">
          <GhostSelfPaceCard
            blocks={blocks}
            sessions={sessions ?? []}
            exams={academicState?.trialExams ?? []}
            onStartQuickFocus={onStartFocus}
          />

          <section
            aria-label="Seri koruması ve dinlenme günü"
            data-testid="rest-day-freeze-card"
            className="tc-glass-panel rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Odak Serisi: <span className="font-mono-tabular text-sky-800 dark:text-sky-300">{streakDays} gün</span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                  Haftalık Dinlenme Hakkı: {restStatus.remaining}/{restStatus.quota}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  {AUTONOMY_LEVEL_CONFIG[autonomyLevel].studentBannerText}
                </span>
              </div>
              {restStatus.isTodayFrozen ? (
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Bugün empatik dinlenme günü aktif: serin koruma altında ve bekleyen blokların cezasız olarak uygun günlere kaydırıldı.
                </p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Yorulduğun veya okul yükünün arttığı günlerde serini kırmadan 1 dinlenme günü ilan edebilirsin.
                </p>
              )}
              {busyConflicts.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <span>
                    Aile takvimi çakışması: {busyConflicts[0].dersAdi} ({busyConflicts[0].windowLabel} · {busyConflicts[0].windowRange})
                  </span>
                  {onUpdateBlock && (
                    <GlassActionButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        const targetConflict = busyConflicts[0];
                        const blk = blocks.find((b) => b.blockId === targetConflict.blockId);
                        if (!blk) return;
                        const safeSlot = pickSlotAvoidingFamilyWindows({
                          existingBlocks: blocks.filter((b) => b.blockId !== blk.blockId),
                          busyWindows: familyBusyWindows,
                          durationDk: blk.sureDk || 45,
                          minDayOffset: 0,
                          preferredHour: 17,
                        });
                        void onUpdateBlock(blk.blockId, { baslangicZamani: safeSlot.toISOString() });
                        setMoveStatusNotice(
                          `"${blk.dersAdi}" bloğu aile takvimi dışındaki uygun saate kaydırıldı.`
                        );
                      }}
                    >
                      Çakışmayı Uygun Saate Kaydır
                    </GlassActionButton>
                  )}
                </div>
              )}
            </div>

            {onActivateRestDay && (
              <div className="shrink-0">
                <GlassActionButton
                  variant={restStatus.isTodayFrozen ? 'emerald' : 'secondary'}
                  size="sm"
                  disabled={restStatus.isTodayFrozen || restStatus.remaining <= 0 || isActivatingRestDay}
                  onClick={async () => {
                    if (isActivatingRestDay) return;
                    setIsActivatingRestDay(true);
                    try {
                      await onActivateRestDay('Planlı zihinsel dinlenme ve toparlanma');
                    } finally {
                      setIsActivatingRestDay(false);
                    }
                  }}
                >
                  {isActivatingRestDay && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {restStatus.isTodayFrozen
                    ? 'Dinlenme Günü Aktif'
                    : restStatus.remaining <= 0
                    ? 'Haftalık Hak Kullanıldı'
                    : 'Bugünü Dinlenme Günü İlan Et'}
                </GlassActionButton>
              </div>
            )}
          </section>

          <CollapsibleToolCard
            title="Günlük Alışkanlık Zinciri"
            summary="Su, uyku, tekrar ve odak rutinlerini günlük zincir olarak işaretle."
            icon={<Flame className="h-4 w-4" />}
          >
            <DailyHabitChainCard userUid={profile.uid} />
          </CollapsibleToolCard>

          <CollapsibleToolCard
            title="Haftalık Karşılaştırma & XP Ödül Cüzdanı"
            summary={`${xpTotal} XP · Bu haftayı geçen haftayla kıyasla ve ödül kilometre taşlarını gör.`}
            icon={<Trophy className="h-4 w-4" />}
          >
            <div className="space-y-4">
              <RewardProgressWallet
                xpTotal={xpTotal}
                studentId={profile.id}
                celebratedMilestoneIds={celebratedMilestoneIds}
                compact
              />
              <WeeklyComparisonCard blocks={blocks} sessions={sessions} />
            </div>
          </CollapsibleToolCard>

          <CollapsibleToolCard
            title="Tükenmişlik & Aşırı Yük Erken Uyarısı"
            summary="Arka arkaya yoğun bloklarda zihinsel yorgunluk riskini kontrol et."
            icon={<HeartPulse className="h-4 w-4" />}
          >
            <BurnoutEarlyWarningCard
              sessions={sessions}
              blocks={blocks}
              viewerRole="ogrenci"
              onLightenTomorrow={
                onActivateRestDay && restStatus.remaining > 0 && !restStatus.isTodayFrozen
                  ? () => {
                      void onActivateRestDay('Planlı zihinsel dinlenme ve toparlanma');
                    }
                  : undefined
              }
            />
          </CollapsibleToolCard>

          <CollapsibleToolCard
            title="Okul / Kurs Takvimi İçe Aktar (.ics)"
            summary="Okulundan veya dershaneden aldığın .ics dosyasını tek tıkla programa aktar."
            icon={<Calendar className="h-4 w-4" />}
          >
            <IcsCalendarImportCard
              onImportStudyBlocks={async (drafts) => {
                if (onBulkAddBlocks) {
                  await onBulkAddBlocks(drafts);
                } else {
                  for (const blk of drafts) {
                    await onAddBlock(blk);
                  }
                }
              }}
              onImportExamEvent={(input) => {
                onAddExamEvent({
                  baslik: input.ad,
                  dersAdi: input.dersAdi || 'Genel',
                  tarih: input.tarih,
                  tur: 'okul_yazilisi',
                });
              }}
            />
          </CollapsibleToolCard>
        </div>
      )}

      {/* Sağdan Açılan Haftalık Program Oluştur Çekmecesi (Drawer) */}
      {showPlanConfigDrawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-config-drawer-title"
          onClick={() => {
            if (!isSubmittingConfig) setShowPlanConfigDrawer(false);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
        >
          <form
            id="planner-config-section"
            noValidate
            onSubmit={handlePlanConfigSubmit}
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel flex h-full w-full max-w-2xl flex-col overflow-y-auto shadow-2xl"
          >
            <div className="h-[2px] w-full shrink-0 bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="plan-config-drawer-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Haftalık Program Oluştur
              </h2>
              <GlassActionButton
                variant="secondary"
                iconOnly
                disabled={isSubmittingConfig}
                onClick={() => setShowPlanConfigDrawer(false)}
                aria-label="Haftalık program oluşturma çekmecesini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="flex-1 space-y-6 p-5">
              {planConfigError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
                >
                  {planConfigError}
                </div>
              )}

              <section className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Çalışabileceğin Günler
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DAY_NAMES.map((name, idx) => {
                      const selected = musaitGunler.includes(idx);
                      return (
                        <GlassActionButton
                          key={name}
                          variant={selected ? 'primary' : 'secondary'}
                          size="sm"
                          aria-pressed={selected}
                          onClick={() => toggleDay(idx)}
                        >
                          {name}
                        </GlassActionButton>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="planner-avail-start"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Başlangıç Saati (24 Saat)
                    </label>
                    <TimePicker24h
                      id="planner-avail-start"
                      value={baslangicSaati}
                      onChange={setBaslangicSaati}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="planner-avail-end"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Bitiş Saati (24 Saat)
                    </label>
                    <TimePicker24h
                      id="planner-avail-end"
                      value={bitisSaati}
                      onChange={setBitisSaati}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    En Dinç Olduğun Enerji Penceresi (Zor dersleri bu saatlere yerleştirir)
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {ENERGY_WINDOW_PRESETS.map((preset) => {
                      const active = peakEnergySlot === preset.id;
                      return (
                        <GlassInteractiveButton
                          key={preset.id}
                          aria-pressed={active}
                          onClick={() => setPeakEnergySlot(preset.id)}
                          contentClassName="relative z-10 text-left space-y-0.5"
                          className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'border-sky-600 bg-sky-100/80 text-slate-950 font-semibold dark:border-sky-400 dark:bg-sky-950/60 dark:text-white'
                              : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-sky-400 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
                          }`}
                        >
                          <p className="font-semibold">{preset.label}</p>
                          <p className="text-[11px] font-normal opacity-80">{preset.shortLabel}</p>
                        </GlassInteractiveButton>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Seçili pencere: <strong>{resolveEnergyWindow(null, peakEnergySlot).label}</strong>
                  </p>
                </div>
              </section>

              {/* Sabit Okul / Dershane Saatleri (#1) */}
              <section
                aria-label="Sabit okul ve dershane saatleri"
                data-testid="recurring-fixed-slots-editor"
                className="space-y-3 border-t border-slate-200 pt-5 dark:border-[#1f2633]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Sabit Okul / Dershane Saatleri
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Otomatik program oluşturucu bu kilitli saatleri atlayarak blokları yerleştirir.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setFixedError(null);
                        setSabitBloklar((prev) =>
                          sanitizeRecurringFixedSlots([
                            ...prev,
                            {
                              id: `fixed-okul-${Date.now()}`,
                              label: 'Okul Dersleri',
                              days: [0, 1, 2, 3, 4],
                              startTime: '08:30',
                              endTime: '15:30',
                              category: 'okul',
                            },
                          ])
                        );
                      }}
                    >
                      + Hafta İçi Okul (08:30–15:30)
                    </GlassActionButton>
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setFixedError(null);
                        setSabitBloklar((prev) =>
                          sanitizeRecurringFixedSlots([
                            ...prev,
                            {
                              id: `fixed-dershane-${Date.now()}`,
                              label: 'Dershane Etüt & Ders',
                              days: [5],
                              startTime: '09:00',
                              endTime: '13:00',
                              category: 'dershane',
                            },
                          ])
                        );
                      }}
                    >
                      + Cmt Dershane (09:00–13:00)
                    </GlassActionButton>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <label htmlFor="fixed-slot-cat" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Kategori
                      </label>
                      <select
                        id="fixed-slot-cat"
                        value={fixedCategory}
                        onChange={(e) => setFixedCategory(e.target.value as RecurringFixedCategory)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-100 min-h-[36px]"
                      >
                        {(Object.keys(FIXED_CATEGORY_LABELS) as RecurringFixedCategory[]).map((cat) => (
                          <option key={cat} value={cat}>
                            {FIXED_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor="fixed-slot-label" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Başlık
                      </label>
                      <input
                        id="fixed-slot-label"
                        type="text"
                        value={fixedLabel}
                        onChange={(e) => setFixedLabel(e.target.value)}
                        placeholder="Örn: Lise Dersleri"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-100 min-h-[36px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="fixed-slot-start" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Başlangıç
                      </label>
                      <TimePicker24h
                        id="fixed-slot-start"
                        value={fixedStart}
                        onChange={setFixedStart}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="fixed-slot-end" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Bitiş
                      </label>
                      <TimePicker24h
                        id="fixed-slot-end"
                        value={fixedEnd}
                        onChange={setFixedEnd}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_NAMES.map((name, idx) => {
                        const active = fixedDays.includes(idx);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() =>
                              setFixedDays((prev) =>
                                prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                              )
                            }
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-sky-600 bg-sky-100 text-sky-950 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-100'
                                : 'border-slate-300 bg-white text-slate-600 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-400'
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>

                    <GlassActionButton
                      type="button"
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        setFixedError(null);
                        const lbl = fixedLabel.trim() || FIXED_CATEGORY_LABELS[fixedCategory];
                        if (fixedDays.length === 0) {
                          setFixedError('Lütfen en az bir gün seçin.');
                          return;
                        }
                        const [sh, sm] = fixedStart.split(':').map(Number);
                        const [eh, em] = fixedEnd.split(':').map(Number);
                        if (eh * 60 + em <= sh * 60 + sm) {
                          setFixedError('Bitiş saati başlangıç saatinden sonra olmalıdır.');
                          return;
                        }
                        setSabitBloklar((prev) =>
                          sanitizeRecurringFixedSlots([
                            ...prev,
                            {
                              id: `fixed-${Date.now()}`,
                              label: lbl,
                              days: fixedDays,
                              startTime: fixedStart,
                              endTime: fixedEnd,
                              category: fixedCategory,
                            },
                          ])
                        );
                        setFixedLabel('');
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Sabit Saat Ekle
                    </GlassActionButton>
                  </div>

                  {fixedError && (
                    <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
                      {fixedError}
                    </p>
                  )}

                  {sabitBloklar.length > 0 && (
                    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-[#1f2633] dark:border-[#1f2633] dark:bg-[#0d1017]">
                      {sabitBloklar.map((slot) => (
                        <li key={slot.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {FIXED_CATEGORY_LABELS[slot.category]}: {slot.label}
                            </span>
                            <span className="ml-2 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                              {slot.days.map((d) => DAY_NAMES[d]).join(', ')} · {slot.startTime}–{slot.endTime}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSabitBloklar((prev) => prev.filter((item) => item.id !== slot.id))
                            }
                            aria-label={`${slot.label} sabit saatini kaldır`}
                            className="rounded p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#1f2633]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Dersler ve Haftalık Saat Hedefleri
                  </h3>
                  <GlassActionButton
                    variant="secondary"
                    size="sm"
                    onClick={addSubject}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Ders Ekle
                  </GlassActionButton>
                </div>

                <div className="space-y-3">
                  {dersler.map((subj, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-5">
                        <label
                          htmlFor={`planner-subj-name-${idx}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Ders Adı
                        </label>
                        <input
                          id={`planner-subj-name-${idx}`}
                          type="text"
                          value={subj.dersAdi}
                          onChange={(e) =>
                            setDersler((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, dersAdi: e.target.value } : item
                              )
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`planner-subj-hours-${idx}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Haftalık Saat
                        </label>
                        <input
                          id={`planner-subj-hours-${idx}`}
                          type="number"
                          min={1}
                          max={25}
                          value={subj.haftalikSaatHedefi}
                          onChange={(e) =>
                            setDersler((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, haftalikSaatHedefi: Number(e.target.value) }
                                  : item
                              )
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`planner-subj-prio-${idx}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Öncelik
                        </label>
                        <select
                          id={`planner-subj-prio-${idx}`}
                          value={subj.oncelik}
                          onChange={(e) =>
                            setDersler((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      oncelik: e.target.value as SubjectPreference['oncelik'],
                                    }
                                  : item
                              )
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                        >
                          <option value="yuksek">Yüksek</option>
                          <option value="orta">Orta</option>
                          <option value="normal">Normal</option>
                        </select>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <GlassActionButton
                          variant="secondary"
                          iconOnly
                          aria-label={`${subj.dersAdi} dersini kaldır`}
                          onClick={() => removeSubject(idx)}
                          disabled={dersler.length <= 1}
                        >
                          <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                        </GlassActionButton>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="planner-blocked-sites"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Odak Modunda Uyarılacak Dikkat Dağıtıcı Siteler (virgülle ayır)
                  </label>
                  <input
                    id="planner-blocked-sites"
                    type="text"
                    value={sitelerText}
                    onChange={(e) => setSitelerText(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                  />
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-500/30 dark:bg-sky-950/20">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smartBalance}
                      onChange={(e) => setSmartBalance(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-800 focus:ring-sky-600"
                    />
                    <div className="space-y-1 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        <Sparkles className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                        Akıllı Dengeleme (Deneme Analizi + Yanlış Kutusu + Sınav Takvimi)
                      </span>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {smartSignals.weakestSubject
                          ? `En düşük deneme dersi (${smartSignals.weakestSubject})`
                          : 'Deneme sinyali yok'}
                        {' · '}
                        {dueMistakesCount > 0
                          ? `${dueMistakesCount} tekrar kartı`
                          : 'Bekleyen tekrar kartı yok'}
                        {smartSignals.upcomingExamSubjects &&
                        smartSignals.upcomingExamSubjects.length > 0
                          ? ` · 7 gün içindeki sınavlar: ${smartSignals.upcomingExamSubjects.join(', ')}`
                          : ''}
                        {' ağırlıklarına göre blok önceliğini otomatik dengeler.'}
                      </p>
                    </div>
                  </label>
                </div>
              </section>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <GlassActionButton
                variant="secondary"
                size="md"
                disabled={isSubmittingConfig}
                onClick={() => setShowPlanConfigDrawer(false)}
              >
                İptal
              </GlassActionButton>
              <GlassActionButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isBusy || isSubmittingConfig}
              >
                {(isBusy || isSubmittingConfig) && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isBusy || isSubmittingConfig
                  ? 'Program Oluşturuluyor...'
                  : 'Kaydet ve Haftalık Programı Oluştur'}
              </GlassActionButton>
            </div>
          </form>
        </div>
      )}

      {/* Çalışma Bloğu Düzenleme Modalı */}
      {editingBlock && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-block-modal-title"
          onClick={() => {
            if (!isSavingEdit) setEditingBlock(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            noValidate
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2 id="edit-block-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Çalışma Bloğunu Düzenle
              </h2>
              <GlassActionButton
                variant="secondary"
                iconOnly
                disabled={isSavingEdit}
                onClick={() => setEditingBlock(null)}
                aria-label="Düzenleme penceresini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="space-y-4 p-5">
              {editError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200">
                  {editError}
                </p>
              )}

              <div>
                <label htmlFor="edit-block-ders" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ders Adı
                </label>
                <input
                  id="edit-block-ders"
                  type="text"
                  value={editDersAdi}
                  onChange={(e) => setEditDersAdi(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-block-saat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Başlangıç Saati (24 Saat)
                  </label>
                  <TimePicker24h
                    id="edit-block-saat"
                    value={editSaat}
                    onChange={setEditSaat}
                  />
                </div>
                <div>
                  <label htmlFor="edit-block-sure" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Süre (dk)
                  </label>
                  <input
                    id="edit-block-sure"
                    type="number"
                    min={15}
                    max={120}
                    value={editSureDk}
                    onChange={(e) => setEditSureDk(Number(e.target.value))}
                    className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-block-not" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Konu Notu
                </label>
                <input
                  id="edit-block-not"
                  type="text"
                  value={editKonuNotu}
                  onChange={(e) => setEditKonuNotu(e.target.value)}
                  placeholder="Örn: Türev tekrar"
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <GlassActionButton
                  variant="secondary"
                  size="md"
                  disabled={isSavingEdit}
                  onClick={() => setEditingBlock(null)}
                >
                  İptal
                </GlassActionButton>
                <GlassActionButton
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSavingEdit}
                >
                  {isSavingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {isSavingEdit ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </GlassActionButton>
              </div>
            </div>
          </form>
        </div>
      )}
      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteBlock)}
        title="Çalışma Bloğunu Sil"
        description={
          pendingDeleteBlock
            ? `"${pendingDeleteBlock.dersAdi}" (${formatTime24h(pendingDeleteBlock.baslangicZamani)} · ${pendingDeleteBlock.sureDk} dk) çalışma bloğunu haftalık programından silmek istediğine emin misin?`
            : ''
        }
        confirmLabel="Evet, Bloğu Sil"
        isBusy={deletingBlockId !== null}
        onCancel={() => {
          if (deletingBlockId === null) setPendingDeleteBlock(null);
        }}
        onConfirm={() => {
          if (pendingDeleteBlock) {
            void handleDeleteBlockSafe(pendingDeleteBlock.blockId);
          }
        }}
      />
      <AutopilotModal
        isOpen={showAutopilotModal}
        preview={autopilotPreview}
        isApplying={isApplyingAutopilot}
        onClose={() => {
          if (!isApplyingAutopilot) setShowAutopilotModal(false);
        }}
        onApply={handleApplyAutopilot}
      />

      {/* Sağdan Açılan Tek Blok Ekle Çekmecesi (Drawer) */}
      {showAddForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-block-drawer-title"
          onClick={() => {
            if (!isSubmittingBlock) setShowAddForm(false);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
        >
          <form
            ref={addBlockFormRef}
            id="manual-add-block-form"
            noValidate
            onSubmit={handleAddSubmit}
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel flex h-full w-full max-w-md flex-col overflow-y-auto shadow-2xl"
          >
            <div className="h-[2px] w-full shrink-0 bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="add-block-drawer-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Yeni Çalışma Bloğu Ekle
              </h2>
              <GlassActionButton
                variant="secondary"
                iconOnly
                disabled={isSubmittingBlock}
                onClick={() => setShowAddForm(false)}
                aria-label="Blok ekleme çekmecesini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="flex-1 space-y-4 p-5">
              <div className="flex flex-col gap-2 rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs dark:border-sky-500/35 dark:bg-[#102538]">
                <span className="text-sky-950 dark:text-sky-100 leading-relaxed">
                  <strong className="font-semibold">Dikkat Röntgeni Önerisi:</strong>{' '}
                  {idealBlockRecommendation.bannerText}
                </span>
                <GlassActionButton
                  variant="primary"
                  size="xs"
                  onClick={() => {
                    setSureDk(idealBlockRecommendation.sureDk);
                    setRecommendedMolaDk(idealBlockRecommendation.molaDk);
                  }}
                  className="self-start"
                >
                  Öneriyi Uygula ({idealBlockRecommendation.sureDk} dk)
                </GlassActionButton>
              </div>

              {formError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300">
                  {formError}
                </p>
              )}

              <div>
                <label
                  htmlFor="manual-ders"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Ders Adı
                </label>
                <input
                  id="manual-ders"
                  type="text"
                  value={dersAdi}
                  onChange={(e) => setDersAdi(e.target.value)}
                  required
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                  placeholder="Örn: Matematik"
                />
              </div>

              {manualOverlapWarning && (
                <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-600/40 dark:bg-amber-950/35 dark:text-amber-200">
                  {manualOverlapWarning}
                </p>
              )}

              <div>
                <label
                  htmlFor="manual-tarih"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Tarih
                </label>
                <input
                  id="manual-tarih"
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  required
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="manual-saat"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Başlangıç Saati (24 Saat)
                  </label>
                  <TimePicker24h
                    id="manual-saat"
                    value={saat}
                    onChange={setSaat}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-sure"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Süre (dk)
                  </label>
                  <input
                    id="manual-sure"
                    type="number"
                    min={15}
                    max={120}
                    value={sureDk}
                    onChange={(e) => setSureDk(Number(e.target.value))}
                    required
                    className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="manual-curriculum"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Müfredat Konusu (Opsiyonel)
                </label>
                <select
                  id="manual-curriculum"
                  value={selectedCurriculumId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCurriculumId(id);
                    const found = CURRICULUM_CATALOG.find((c) => c.id === id);
                    if (found) {
                      setDersAdi(found.dersAdi);
                      setKonuNotu(found.konu);
                    }
                  }}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="">Serbest konu yaz</option>
                  {CURRICULUM_CATALOG.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.dersAdi} · {item.konu}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="manual-not"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Konu Notu
                </label>
                <input
                  id="manual-not"
                  type="text"
                  value={konuNotu}
                  onChange={(e) => setKonuNotu(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                  placeholder="Örn: Türev tekrar"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <GlassActionButton
                variant="secondary"
                size="md"
                disabled={isSubmittingBlock}
                onClick={() => setShowAddForm(false)}
              >
                İptal
              </GlassActionButton>
              <GlassActionButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmittingBlock}
              >
                {isSubmittingBlock && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isSubmittingBlock ? 'Kaydediliyor...' : 'Bloğu Kaydet'}
              </GlassActionButton>
            </div>
          </form>
        </div>
      )}

      {/* Durum Şeridi Detay Modalı */}
      {activeStatusDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-detail-modal-title"
          onClick={() => setActiveStatusDetail(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="status-detail-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                {activeStatusDetail === 'blocks' && 'Haftalık Blok İlerlemesi'}
                {activeStatusDetail === 'focus' && 'Odak Süresi & Ödül Sözleşmesi'}
                {activeStatusDetail === 'curriculum' && 'Müfredat İlerleme Özeti'}
                {activeStatusDetail === 'distraction' && 'Dikkat Uyarıları & Ritim Röntgeni'}
                {activeStatusDetail === 'exams' && 'Sınav Takvimi & Geri Sayım'}
              </h2>
              <GlassActionButton
                variant="secondary"
                iconOnly
                onClick={() => setActiveStatusDetail(null)}
                aria-label="Detay penceresini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="p-5 space-y-4">
              {activeStatusDetail === 'blocks' && (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamamlanan</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                        {completedBlocksCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Bekleyen</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-amber-700 dark:text-amber-400">
                        {blocks.length - completedBlocksCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Toplam</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                        {blocks.length}
                      </p>
                    </div>
                  </div>
                  {subjectWeeklyBalance.items.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Ders Bazlı Haftalık Saat Hedefi
                      </p>
                      <div className="space-y-2">
                        {subjectWeeklyBalance.items.map((item) => (
                          <div key={`modal-bal-${item.dersAdi}`} className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-300">{item.dersAdi}</span>
                            <span className="font-mono-tabular text-slate-900 dark:text-white">
                              {item.totalScheduledMinutes}/{item.targetMinutes} dk (%{item.scheduledPct})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <GlassActionButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setFilter('week');
                        setActiveStatusDetail(null);
                      }}
                    >
                      Tüm Haftayı Gör
                    </GlassActionButton>
                    <GlassActionButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setActiveStatusDetail(null);
                        setShowAddForm(true);
                      }}
                    >
                      + Tek Blok Ekle
                    </GlassActionButton>
                  </div>
                </>
              )}

              {activeStatusDetail === 'focus' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Son 7 Gün Odak</p>
                      <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                        {analysis.totalFocusedMinutes} dk
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Günlük Hedef</p>
                      <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-800 dark:text-sky-300">
                        {profile.gunlukHedefDk} dk
                      </p>
                    </div>
                  </div>
                  <ContractRewardBar
                    goalContract={goalContract}
                    totalFocusedMinutes={analysis.totalFocusedMinutes}
                    gunlukHedefDk={profile.gunlukHedefDk}
                    compact
                  />
                </>
              )}

              {activeStatusDetail === 'curriculum' && (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamamlanan Konu</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                        {curriculumProgress.completedCount} / {curriculumProgress.totalTopics}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Çalışılıyor</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-800 dark:text-sky-300">
                        {curriculumProgress.inProgressCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Tekrar Gerekli</p>
                      <p className="mt-1 font-mono-tabular text-lg font-bold text-amber-700 dark:text-amber-400">
                        {curriculumProgress.reviewNeededCount}
                      </p>
                    </div>
                  </div>
                  {onOpenCurriculum && (
                    <div className="flex justify-end">
                      <GlassActionButton
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setActiveStatusDetail(null);
                          onOpenCurriculum();
                        }}
                      >
                        Müfredat Haritasına Git
                      </GlassActionButton>
                    </div>
                  )}
                </>
              )}

              {activeStatusDetail === 'distraction' && (
                <>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Son 7 günde toplam{' '}
                    <strong className="font-mono-tabular text-slate-900 dark:text-white">
                      {analysis.totalDistractionWarnings} kez
                    </strong>{' '}
                    dikkat dağıtıcı site/odak uyarısı kaydedildi.
                  </p>
                  <FocusXrayCard sessions={sessions} blocks={blocks} compact />
                </>
              )}

              {activeStatusDetail === 'exams' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <CalendarClock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Yaklaşan Sınavlar ({examCountdown.items.length})
                      </span>
                      {examCountdown.isExamWeekActive && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                          Sınav Haftası
                        </span>
                      )}
                    </div>
                    <GlassActionButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setShowExamForm((v) => !v);
                        setExamFormError(null);
                      }}
                    >
                      {showExamForm ? 'Vazgeç' : '+ Sınav Tarihi Ekle'}
                    </GlassActionButton>
                  </div>

                  {showExamForm && (
                    <form
                      noValidate
                      onSubmit={handleAddSchoolExam}
                      className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      {examFormError && (
                        <p role="alert" className="sm:col-span-2 text-xs font-medium text-red-700 dark:text-red-300">
                          {examFormError}
                        </p>
                      )}
                      <div>
                        <label htmlFor="cal-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Sınav / Yazılı Başlığı
                        </label>
                        <input
                          id="cal-title"
                          type="text"
                          value={newExamTitle}
                          onChange={(e) => {
                            setNewExamTitle(e.target.value);
                            if (examFormError) setExamFormError(null);
                          }}
                          placeholder="Örn: Fizik 2. Yazılı"
                          className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="cal-subject" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Ders
                        </label>
                        <input
                          id="cal-subject"
                          type="text"
                          value={newExamSubject}
                          onChange={(e) => setNewExamSubject(e.target.value)}
                          className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="cal-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Tarih
                        </label>
                        <input
                          id="cal-date"
                          type="date"
                          value={newExamDate}
                          onChange={(e) => setNewExamDate(e.target.value)}
                          className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <select
                          aria-label="Sınav türü"
                          value={newExamType}
                          onChange={(e) => setNewExamType(e.target.value as 'okul_yazilisi' | 'deneme')}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                        >
                          <option value="okul_yazilisi">Yazılı</option>
                          <option value="deneme">Deneme</option>
                        </select>
                        <GlassActionButton
                          type="submit"
                          variant="primary"
                          size="xs"
                          className="shrink-0"
                        >
                          Ekle
                        </GlassActionButton>
                      </div>
                    </form>
                  )}

                  {examCountdown.items.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                      Yaklaşan yazılı veya deneme kaydı bulunmuyor.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {examCountdown.items.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-[#1f2633] dark:bg-[#07090d]"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-400">
                              {ev.dersAdi} · {ev.tarih}
                            </p>
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {ev.baslik}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-tabular text-xs font-bold text-amber-700 dark:text-amber-400">
                              {ev.daysLeft === 0 ? 'Bugün' : `${ev.daysLeft} gün`}
                            </span>
                            {ev.tur !== 'resmi_sinav' && (
                              <>
                                <GlassInteractiveButton
                                  disabled={isSubmittingBlock}
                                  onClick={() =>
                                    void handleQuickSubjectBlock(
                                      ev.dersAdi,
                                      `Sınav Haftası Hazırlığı: ${ev.baslik}`
                                    )
                                  }
                                  contentClassName="relative z-10 inline-flex items-center"
                                  className="rounded-lg px-2 py-1 min-h-[32px] text-[11px] font-semibold text-sky-800 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40"
                                >
                                  + Blok
                                </GlassInteractiveButton>
                                <GlassInteractiveButton
                                  onClick={() => onDeleteExamEvent(ev.id)}
                                  aria-label={`${ev.baslik} tarihini sil`}
                                  contentClassName="relative z-10 inline-flex items-center"
                                  className="rounded-lg px-2 py-1 min-h-[32px] text-[11px] text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/35 dark:hover:text-red-300"
                                >
                                  Sil
                                </GlassInteractiveButton>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ExamScheduleScannerModal
        isOpen={showExamScannerModal}
        onClose={() => setShowExamScannerModal(false)}
        onCommitExams={async ({ examEvents, prepBlocks }) => {
          examEvents.forEach((ev) => onAddExamEvent(ev));
          if (onBulkAddBlocks) {
            await onBulkAddBlocks(prepBlocks);
          } else {
            for (const blk of prepBlocks) {
              await onAddBlock(blk);
            }
          }
        }}
      />

      <RescheduleDiffPreviewModal
        isOpen={showRescueModal}
        summary={rescueSummary}
        aiSource={rescueSource}
        suggestions={rescueSuggestions}
        isApplying={isApplyingRescue}
        onRetryAi={() => void handleOpenRescuePreview()}
        onApply={handleApplyRescue}
        onClose={() => setShowRescueModal(false)}
      />

      <MicroStartDrawer
        block={microStartBlock}
        energyScore={3}
        onClose={() => setMicroStartBlock(null)}
        onLaunchFullFocus={(blk, customMin) => {
          setMicroStartBlock(null);
          onStartFocus({
            ...blk,
            sureDk: customMin ?? blk.sureDk,
          });
        }}
      />

      {showWeeklyReportModal && (
        <div
          id="student-weekly-report-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-weekly-report-title"
          onClick={() => setShowWeeklyReportModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            id="student-weekly-report-card"
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl shadow-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500 print:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-[#1f2633]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  TimeCoach AI · Öğrenci Raporu
                </p>
                <h2
                  id="student-weekly-report-title"
                  className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Haftalık İlerleme Karnesi
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {weeklyReportMetrics.studentName} · {weeklyReportMetrics.sinifDuzeyi} ·{' '}
                  {weeklyReportMetrics.hedefSinav} · {weeklyReportMetrics.weekRangeLabel}
                </p>
              </div>
              <GlassActionButton
                type="button"
                variant="secondary"
                iconOnly
                onClick={() => setShowWeeklyReportModal(false)}
                aria-label="Karne penceresini kapat"
                className="print:hidden"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Odak Süresi / Haftalık Hedef
                  </p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                    {weeklyReportMetrics.weeklyFocusMinutes} / {weeklyReportMetrics.weeklyTargetMinutes} dk
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-sky-700 dark:text-sky-400">
                    %{weeklyReportMetrics.focusCompletionPct} tamamlanma · {weeklyReportMetrics.completedBlocksCount}/{weeklyReportMetrics.totalBlocksCount} blok
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Yanlış Kutusu Tekrar Oranı
                  </p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                    %{weeklyReportMetrics.mistakeReviewRatePct}
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                    {weeklyReportMetrics.reviewedMistakeCards}/{weeklyReportMetrics.totalMistakeCards} kart tekrar edildi · {weeklyReportMetrics.dueMistakeCards} bekleyen
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Deneme Net Trendi
                  </p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                    {weeklyReportMetrics.latestExamNet !== null ? `${weeklyReportMetrics.latestExamNet} net` : '—'}
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-xs text-emerald-700 dark:text-emerald-400">
                    {weeklyReportMetrics.overallNetChange !== null
                      ? `Toplam değişim: ${weeklyReportMetrics.overallNetChange >= 0 ? '+' : ''}${weeklyReportMetrics.overallNetChange}`
                      : weeklyReportMetrics.targetNet
                      ? `Hedef: ${weeklyReportMetrics.targetNet} net`
                      : 'İlk deneme kaydını ekleyebilirsin'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Deneme Net Geçmişi
                </h3>
                {weeklyReportMetrics.examPoints.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                    Henüz deneme kaydı bulunmuyor.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-[#1f2633]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 dark:bg-[#07090d] dark:text-slate-300">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Tarih</th>
                          <th className="px-3.5 py-2.5 font-semibold">Deneme Sınavı</th>
                          <th className="px-3.5 py-2.5 font-semibold">Toplam Net</th>
                          <th className="px-3.5 py-2.5 font-semibold">Değişim</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1f2633]">
                        {weeklyReportMetrics.examPoints.map((pt) => (
                          <tr key={pt.id} className="bg-white dark:bg-[#11161f]">
                            <td className="px-3.5 py-2.5 font-mono-tabular text-slate-600 dark:text-slate-300">
                              {pt.tarih}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                              {pt.sinavAdi} ({pt.sinavTipi})
                            </td>
                            <td className="px-3.5 py-2.5 font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                              {pt.toplamNet}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono-tabular">
                              {pt.deltaFromPrev === null ? (
                                '—'
                              ) : (
                                <span
                                  className={
                                    pt.deltaFromPrev >= 0
                                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                      : 'font-semibold text-red-700 dark:text-red-400'
                                  }
                                >
                                  {pt.deltaFromPrev >= 0 ? `+${pt.deltaFromPrev}` : pt.deltaFromPrev}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-[#1f2633] print:hidden">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleDownloadStudentReportHtml}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  HTML İndir
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handlePrintStudentReport}
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  PDF Olarak Yazdır / Kaydet
                </GlassActionButton>
              </div>
            </div>
          </div>
        </div>
      )}
      <ZenTodayMode
        isOpen={showZenToday}
        onClose={() => setShowZenToday(false)}
        studentName={profile.adSoyad}
        blocks={blocks}
        sessions={sessions}
        onStartFocusBlock={(blockId) => {
          const found = blocks.find((b) => b.blockId === blockId);
          if (found) onStartFocus(found);
        }}
      />
    </div>
  );
}
