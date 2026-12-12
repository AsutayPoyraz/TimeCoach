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
  Download,
  Loader2,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Printer,
  ScanLine,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AcademicToolkitState,
  AutopilotPlanSlot,
  CoachFeedback,
  CoachLog,
  ExamCalendarEvent,
  FocusSession,
  ParentGoalContract,
  StudyBlock,
  SubjectPreference,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import {
  CURRICULUM_CATALOG,
  buildPrintableScheduleHtml,
  buildSmartBoostFromAcademicState,
  computeCurriculumProgress,
  getCurriculumCatalogForProfile,
  getUpcomingExamsWithCountdown,
  isMistakeReviewDue,
  toYmdLocal,
} from '../utils/academicFeatures';
import {
  buildAutopilotRebalancePlan,
  recommendIdealBlockForSubject,
} from '../utils/smartFeatures';
import { DEFAULT_AVAILABILITY } from '../utils/demoSeed';
import { formatTime24h } from '../utils/timeFormat';
import { AutopilotModal } from './AutopilotModal';
import { ContractRewardBar } from './ContractRewardBar';
import { DailyCheckinModal } from './DailyCheckinModal';
import { FocusXrayCard } from './FocusXrayCard';
import { TimePicker24h } from './TimePicker24h';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ExamScheduleScannerModal } from './ExamScheduleScannerModal';
import { RescueWeekBanner } from './RescueWeekBanner';
import { RescheduleDiffPreviewModal } from './RescheduleDiffPreviewModal';
import { MicroStartDrawer } from './MicroStartDrawer';
import { RewardProgressWallet } from './RewardProgressWallet';
import { callRescueWeekAi } from '../lib/v2Service';
import type { RescuedBlockSuggestion } from '../types/timecoach';
import {
  evaluateWellnessScheduleAdaptation,
  markDailyCheckinHandledToday,
  readTodayWellnessCheckin,
  saveTodayWellnessCheckin,
  shouldAutoOpenDailyCheckin,
  type DailyWellnessCheckin,
  type NudgeCopyResult,
} from '../utils/phase4Features';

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
}: WeeklyPlannerViewProps) {
  const initialAvail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const addBlockFormRef = useRef<HTMLFormElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const reminderMenuRef = useRef<HTMLDivElement>(null);

  const [filter, setFilter] = useState<FilterMode>('today');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showReminderMenu, setShowReminderMenu] = useState(false);
  const [activeStatusDetail, setActiveStatusDetail] = useState<StatusMetricKey | null>(null);
  const [openBlockMenuId, setOpenBlockMenuId] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPlanConfigDrawer, setShowPlanConfigDrawer] = useState(false);
  const [showAutopilotModal, setShowAutopilotModal] = useState(false);
  const [isApplyingAutopilot, setIsApplyingAutopilot] = useState(false);
  const [recommendedMolaDk, setRecommendedMolaDk] = useState<number | null>(null);
  const [todayCheckin, setTodayCheckin] = useState<DailyWellnessCheckin | null>(() =>
    readTodayWellnessCheckin()
  );
  const [showDailyCheckinModal, setShowDailyCheckinModal] = useState<boolean>(() =>
    shouldAutoOpenDailyCheckin()
  );
  const [checkinAdaptationNote, setCheckinAdaptationNote] = useState<string | null>(null);
  const [showExamScannerModal, setShowExamScannerModal] = useState(false);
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
  const [dersler, setDersler] = useState<SubjectPreference[]>(initialAvail.dersler);
  const [sitelerText, setSitelerText] = useState(
    initialAvail.dikkatDagiticiSiteler.join(', ')
  );
  const [smartBalance, setSmartBalance] = useState(true);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [showReminderExplain, setShowReminderExplain] = useState(false);
  const [planConfigError, setPlanConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (!showExportMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [showExportMenu]);

  useEffect(() => {
    if (!showReminderMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowReminderMenu(false);
    };
    const handleOutside = (e: MouseEvent) => {
      if (reminderMenuRef.current && !reminderMenuRef.current.contains(e.target as Node)) {
        setShowReminderMenu(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [showReminderMenu]);

  useEffect(() => {
    if (openBlockMenuId === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenBlockMenuId(null);
    };
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-block-action-menu]')) {
        setOpenBlockMenuId(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutside);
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
    const avail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
    setMusaitGunler(avail.musaitGunler);
    setBaslangicSaati(avail.baslangicSaati);
    setBitisSaati(avail.bitisSaati);
    setDersler(avail.dersler);
    setSitelerText(avail.dikkatDagiticiSiteler.join(', '));
  }, [profile.haftalikMusaitlik]);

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
      await onSaveAvailabilityAndGenerate(
        {
          musaitGunler,
          baslangicSaati,
          bitisSaati,
          dersler: validSubjects,
          dikkatDagiticiSiteler:
            parsedSites.length > 0 ? parsedSites : DEFAULT_AVAILABILITY.dikkatDagiticiSiteler,
        },
        smartBalance
      );
      setShowPlanConfigDrawer(false);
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

  const showRescueBanner = !rescueDismissed && overdueBlocks.length >= 2;

  const showCoachBanner =
    !showRescueBanner &&
    latestCoachLog &&
    latestCoachLog.kullaniciTepkisi === null &&
    (latestCoachLog.tetikleyiciDurum === 'pasif_gun' || analysis.inactiveYesterday);

  const handleOpenRescuePreview = async () => {
    if (overdueBlocks.length < 2) return;
    setIsLoadingRescue(true);
    try {
      const res = await callRescueWeekAi({
        missedBlocks: overdueBlocks,
        existingBlocks: blocks,
        energyScore: todayCheckin?.energyScore ?? 3,
      });
      setRescueSuggestions(res.rescuedBlocks);
      setRescueSummary(res.summary);
      setRescueSource(res.source);
      setShowRescueModal(true);
    } finally {
      setIsLoadingRescue(false);
    }
  };

  const handleApplyRescue = async (edited: RescuedBlockSuggestion[]) => {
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

  const handleDismissDailyCheckin = () => {
    markDailyCheckinHandledToday();
    setShowDailyCheckinModal(false);
  };

  const handleSaveDailyCheckin = async (input: {
    sleepHours: number;
    energyScore: 1 | 2 | 3 | 4 | 5;
  }) => {
    const saved = saveTodayWellnessCheckin(input);
    setTodayCheckin(saved);
    const adapted = evaluateWellnessScheduleAdaptation({
      checkin: saved,
      blocks,
      baseSessionDk: profile.oturumSuresiDk || 50,
      baseBreakDk: profile.molaSuresiDk || 10,
    });
    if (adapted.flexedBlockCount > 0 && onUpdateBlock) {
      for (const nextBlk of adapted.nextBlocks) {
        const orig = blocks.find((b) => b.blockId === nextBlk.blockId);
        if (orig && (orig.sureDk !== nextBlk.sureDk || orig.molaDk !== nextBlk.molaDk)) {
          await onUpdateBlock(nextBlk.blockId, {
            sureDk: nextBlk.sureDk,
            molaDk: nextBlk.molaDk,
          });
        }
      }
    }
    setCheckinAdaptationNote(adapted.reasonSummary);
    setShowDailyCheckinModal(false);
  };

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { label: string; items: StudyBlock[] }>();
    for (const block of filteredBlocks) {
      const key = toDayKey(block.baslangicZamani);
      const label = WEEKDAY_FORMATTER.format(new Date(block.baslangicZamani));
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(block);
      } else {
        groups.set(key, { label: key === todayKey ? `Bugün · ${label}` : label, items: [block] });
      }
    }
    return Array.from(groups.entries());
  }, [filteredBlocks, todayKey]);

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

    const [hh, mm] = saat.split(':').map(Number);
    const dt = new Date();
    dt.setHours(Number.isFinite(hh) ? hh : 17, Number.isFinite(mm) ? mm : 0, 0, 0);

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
    } finally {
      editLockRef.current = false;
      setIsSavingEdit(false);
    }
  };

  const handleDeleteBlockSafe = async (blockId: number) => {
    if (deleteBlockLockRef.current || deletingBlockId !== null) return;
    deleteBlockLockRef.current = true;
    setDeletingBlockId(blockId);
    try {
      await onDeleteBlock(blockId);
      setPendingDeleteBlock(null);
    } finally {
      deleteBlockLockRef.current = false;
      setDeletingBlockId(null);
    }
  };

  const handleAcceptCoachAndStart = async () => {
    if (!latestCoachLog || coachLockRef.current || isRespondingCoach) return;
    coachLockRef.current = true;
    setIsRespondingCoach(true);
    try {
      const created = await onRespondCoach(latestCoachLog.logId, 'kabul_etti');
      if (created) {
        onStartFocus(created);
      }
    } finally {
      coachLockRef.current = false;
      setIsRespondingCoach(false);
    }
  };

  const handleDeferCoachSafe = async () => {
    if (!latestCoachLog || coachLockRef.current || isRespondingCoach) return;
    coachLockRef.current = true;
    setIsRespondingCoach(true);
    try {
      await onRespondCoach(latestCoachLog.logId, 'ertele');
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

  const handleAddSchoolExam = (e: FormEvent) => {
    e.preventDefault();
    setExamFormError(null);
    if (!newExamTitle.trim()) {
      setExamFormError('Lütfen sınav veya yazılı başlığını girin.');
      return;
    }
    if (!newExamDate) {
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

  const handleQuickSubjectBlock = async (subject: string, topicNote?: string) => {
    if (addBlockLockRef.current || isSubmittingBlock) return;
    addBlockLockRef.current = true;
    setIsSubmittingBlock(true);
    try {
      const target = new Date();
      target.setHours(Math.min(22, Math.max(17, target.getHours() + 1)), 0, 0, 0);
      await onAddBlock({
        dersAdi: subject,
        konuNotu: topicNote ?? `${subject} konu ve soru tekrarı`,
        baslangicZamani: target.toISOString(),
        sureDk: profile.oturumSuresiDk || 50,
        molaDk: profile.molaSuresiDk || 10,
      });
      setActiveStatusDetail(null);
    } finally {
      addBlockLockRef.current = false;
      setIsSubmittingBlock(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Başlık ve aksiyon özeti */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl lg:whitespace-nowrap">
            Haftalık Çalışma Programı
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap print:hidden">
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              aria-expanded={showExportMenu}
              aria-haspopup="menu"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:bg-[#1a2230] min-h-[40px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Dışa Aktar
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {showExportMenu && (
              <div
                role="menu"
                aria-label="Program dışa aktarma seçenekleri"
                className="absolute left-0 sm:left-auto sm:right-0 z-30 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[#252d3d] dark:bg-[#11161f]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowExportMenu(false);
                    handleDownloadPrintableSchedule();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#1a2230]"
                >
                  <Download className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  Programı İndir (HTML)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowExportMenu(false);
                    window.print();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#1a2230]"
                >
                  <Printer className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  Yazdır
                </button>
              </div>
            )}
          </div>

          {/* Tek Bildirim Zili Açılır Menüsü (Hatırlatıcıları Aç + Hatırlatmayı Önizle) */}
          {(onToggleReminders || nudgePreview) && (
            <div ref={reminderMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={showReminderMenu}
                aria-haspopup="dialog"
                aria-label="Bildirimler ve Hatırlatıcılar"
                onClick={() => setShowReminderMenu((v) => !v)}
                className={`relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  remindersEnabled
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-950/60'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:bg-[#1a2230]'
                }`}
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
              </button>

              {showReminderMenu && (
                <div
                  role="dialog"
                  aria-label="Akıllı Bildirimler ve Hatırlatıcılar"
                  className="fixed left-3 right-3 top-28 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80 z-40 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-3 dark:border-[#252d3d] dark:bg-[#11161f]"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-[#1f2633]">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Akıllı Hatırlatıcılar
                    </p>
                    <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                      {reminderAlertsCount > 0 ? `${reminderAlertsCount} Bekleyen` : 'Güncel'}
                    </span>
                  </div>

                  {nudgePreview && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                      <p className="font-semibold text-sky-800 dark:text-sky-300">
                        15 Dk Öncesi Akıllı Hatırlatma
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {nudgePreview.body}
                      </p>
                      {onSendSampleNudge && (
                        <button
                          type="button"
                          onClick={() => {
                            void onSendSampleNudge().then((res) => {
                              setReminderNotice(res.message);
                            });
                          }}
                          className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:bg-[#1a2230]"
                        >
                          Hatırlatmayı Önizle
                        </button>
                      )}
                    </div>
                  )}

                  {onToggleReminders && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReminderNotice(null);
                          if (!remindersEnabled && remindersSupported && reminderPermission === 'default') {
                            setShowReminderExplain((v) => !v);
                            return;
                          }
                          void onToggleReminders().then((res) => {
                            if (!res.ok && res.reason) {
                              setReminderNotice(res.reason);
                            }
                          });
                        }}
                        className={`flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          remindersEnabled
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200 dark:hover:bg-emerald-950/60'
                            : 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900'
                        }`}
                      >
                        {remindersEnabled ? (
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {remindersEnabled ? 'Hatırlatıcılar Açık (Kapat)' : 'Hatırlatıcıları Aç'}
                      </button>

                      {showReminderExplain && !remindersEnabled && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 text-xs space-y-2 dark:border-sky-500/35 dark:bg-sky-950/25">
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            Tarayıcı izni verdiğinde çalışma bloğundan 15 dakika önce nazik hatırlatma alırsın.
                          </p>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowReminderExplain(false)}
                              className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
                            >
                              Vazgeç
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowReminderExplain(false);
                                void onToggleReminders().then((res) => {
                                  if (!res.ok && res.reason) {
                                    setReminderNotice(res.reason);
                                  }
                                });
                              }}
                              className="min-h-[34px] rounded-lg bg-sky-800 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-900"
                            >
                              İzin Ver ve Aç
                            </button>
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
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            aria-expanded={showAddForm}
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-[#1a2230] transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tek Blok Ekle
          </button>
          <button
            type="button"
            onClick={() => setShowExamScannerModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-200 dark:hover:bg-[#14304a] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ScanLine className="h-4 w-4" aria-hidden="true" />
            Takvim Tara (PDF/Foto)
          </button>
          <button
            type="button"
            aria-expanded={showPlanConfigDrawer}
            onClick={() => setShowPlanConfigDrawer(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Haftalık Program Oluştur
          </button>
        </div>
      </div>

      {/* İnce, Tek Satırlık Tıklanabilir Durum Şeridi */}
      <div
        role="region"
        aria-label="Özet durum şeridi"
        className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300 print:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveStatusDetail('blocks')}
          className="font-mono-tabular font-semibold text-slate-900 hover:text-sky-700 dark:text-white dark:hover:text-sky-300 underline-offset-4 hover:underline min-h-[32px]"
        >
          {completedBlocksCount}/{blocks.length} Blok Tamamlandı
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
        <button
          type="button"
          onClick={() => setActiveStatusDetail('focus')}
          className="font-mono-tabular font-semibold text-slate-900 hover:text-sky-700 dark:text-white dark:hover:text-sky-300 underline-offset-4 hover:underline min-h-[32px]"
        >
          {analysis.totalFocusedMinutes}/{profile.gunlukHedefDk} dk Odak
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
        <button
          type="button"
          onClick={() => setActiveStatusDetail('curriculum')}
          className="font-mono-tabular font-semibold text-slate-900 hover:text-sky-700 dark:text-white dark:hover:text-sky-300 underline-offset-4 hover:underline min-h-[32px]"
        >
          %{curriculumProgress.completionPct} Müfredat
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
        <button
          type="button"
          onClick={() => setActiveStatusDetail('distraction')}
          className="font-mono-tabular font-semibold text-slate-900 hover:text-sky-700 dark:text-white dark:hover:text-sky-300 underline-offset-4 hover:underline min-h-[32px]"
        >
          {analysis.totalDistractionWarnings} Dikkat Uyarısı
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
        <button
          type="button"
          onClick={() => setActiveStatusDetail('exams')}
          className="font-mono-tabular font-semibold text-slate-900 hover:text-sky-700 dark:text-white dark:hover:text-sky-300 underline-offset-4 hover:underline min-h-[32px]"
        >
          {examCountdown.items.length} Sınav Takvimi
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
        <button
          type="button"
          onClick={() => setShowDailyCheckinModal(true)}
          className="font-semibold text-sky-800 hover:text-sky-950 dark:text-sky-300 dark:hover:text-sky-200 underline-offset-4 hover:underline min-h-[32px]"
        >
          {todayCheckin ? `Check-in: ${todayCheckin.energyScore}/5` : 'Günlük Check-in'}
        </button>
      </div>

      {checkinAdaptationNote && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/75 px-4 py-2.5 text-xs text-sky-950 dark:border-sky-500/30 dark:bg-[#102538] dark:text-sky-100 print:hidden"
        >
          <span>{checkinAdaptationNote}</span>
          <button
            type="button"
            onClick={() => setCheckinAdaptationNote(null)}
            className="font-semibold underline underline-offset-2 shrink-0"
          >
            Kapat
          </button>
        </div>
      )}

      {showRescueBanner && (
        <RescueWeekBanner
          overdueBlocks={overdueBlocks}
          energyScore={todayCheckin?.energyScore ?? 3}
          isLoading={isLoadingRescue}
          onOpenRescuePreview={() => void handleOpenRescuePreview()}
          onDismiss={() => setRescueDismissed(true)}
        />
      )}

      <RewardProgressWallet xpTotal={xpTotal} compact />

      {/* Pasif gün tespit edildiğinde empatik AI Koç bildirimi */}
      {showCoachBanner && latestCoachLog && (
        <section
          aria-label="AI Koç önerisi"
          className="rounded-xl border border-sky-200 bg-sky-50/70 p-6 dark:border-sky-500/30 dark:bg-sky-950/20"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-sky-900 dark:text-sky-300">
                AI Koç · Nazik Hatırlatma
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {latestCoachLog.uretilenMesaj}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isRespondingCoach}
                onClick={() => void handleAcceptCoachAndStart()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
              >
                {isRespondingCoach && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {latestCoachLog.onerilenSureDk ?? 25} dk Hafif Tekrara Başla
              </button>
              <button
                type="button"
                disabled={isRespondingCoach}
                onClick={() => void handleDeferCoachSafe()}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
              >
                Daha Sonra
              </button>
              <button
                type="button"
                onClick={onOpenCoachTab}
                className="inline-flex min-h-[40px] items-center px-1 text-xs font-semibold text-sky-900 dark:text-sky-300 underline-offset-4 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                Analizi Gör
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Bugün / Tüm Hafta geçiş anahtarı */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Blok görünüm filtresi"
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
        >
          {(
            [
              { id: 'today', label: 'Bugün' },
              { id: 'week', label: 'Tüm Hafta' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                filter === tab.id
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onApplyAutopilotPlan && (
            <button
              type="button"
              onClick={() => setShowAutopilotModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 active:bg-emerald-200 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-950/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Haftayı Yeniden Dengele (AI Otopilot)
            </button>
          )}
          <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {filteredBlocks.length} çalışma bloğu
          </p>
        </div>
      </div>

      {/* Çalışma blokları listesi */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {filter === 'today' ? 'Bugün için planlı çalışma bloğu yok' : 'Bu görünümde henüz çalışma bloğu yok'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Tek tıkla yeni blok ekleyebilir, tüm haftayı görüntüleyebilir veya yerel kural motoruyla otomatik program üretebilirsin.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {filter === 'today' && blocks.length > 0 && (
              <button
                type="button"
                onClick={() => setFilter('week')}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:bg-[#1a2230]"
              >
                Tüm Haftayı Göster ({blocks.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="min-h-[40px] rounded-lg bg-sky-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              + Tek Blok Ekle
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDay.map(([dayKey, group]) => (
            <section
              key={dayKey}
              className="rounded-xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#0d1017]"
            >
              <div className="border-b border-slate-100 px-5 py-3.5 dark:border-[#1f2633]">
                <h2 className="font-display text-sm font-semibold capitalize text-slate-900 dark:text-white">
                  {group.label}
                </h2>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#1f2633]">
                {group.items.map((block) => {
                  const isDone = block.durum === 'tamamlandi';
                  const isMenuOpen = openBlockMenuId === block.blockId;

                  return (
                    <div
                      key={block.blockId}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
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

                      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                        {!isDone && (
                          <>
                            <button
                              type="button"
                              onClick={() => setMicroStartBlock(block)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-950/60 whitespace-nowrap shrink-0 min-h-[40px]"
                            >
                              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                              2 Dk ile Başla
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartFocus(block)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              Odaklan
                            </button>
                          </>
                        )}
                        <div data-block-action-menu className="relative">
                          <button
                            type="button"
                            aria-expanded={isMenuOpen}
                            aria-haspopup="menu"
                            aria-label={`${block.dersAdi} blok işlemleri`}
                            onClick={() =>
                              setOpenBlockMenuId((prev) =>
                                prev === block.blockId ? null : block.blockId
                              )
                            }
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#252d3d] dark:text-slate-300 dark:hover:bg-[#1a2230] dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
                          >
                            {deletingBlockId === block.blockId ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              aria-label={`${block.dersAdi} seçenekleri`}
                              className="absolute right-0 top-11 z-30 w-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[#252d3d] dark:bg-[#11161f]"
                            >
                              {onUpdateBlock && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenBlockMenuId(null);
                                    openEditModal(block);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#1a2230]"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                                  Düzenle
                                </button>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                disabled={deletingBlockId === block.blockId}
                                onClick={() => {
                                  setOpenBlockMenuId(null);
                                  setPendingDeleteBlock(block);
                                }}
                                className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Sil
                              </button>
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
            className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
          >
            <div className="h-[2px] w-full shrink-0 bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="plan-config-drawer-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Haftalık Program Oluştur
              </h2>
              <button
                type="button"
                disabled={isSubmittingConfig}
                onClick={() => setShowPlanConfigDrawer(false)}
                aria-label="Haftalık program oluşturma çekmecesini kapat"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:bg-[#1a2230] dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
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
                        <button
                          key={name}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleDay(idx)}
                          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                            selected
                              ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950 dark:border-sky-400 dark:bg-[#102538] dark:text-sky-200 dark:hover:bg-[#14304a]'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:border-slate-500'
                          }`}
                        >
                          {name}
                        </button>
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
              </section>

              <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#1f2633]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Dersler ve Haftalık Saat Hedefleri
                  </h3>
                  <button
                    type="button"
                    onClick={addSubject}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Ders Ekle
                  </button>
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
                        <button
                          type="button"
                          aria-label={`${subj.dersAdi} dersini kaldır`}
                          onClick={() => removeSubject(idx)}
                          disabled={dersler.length <= 1}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-red-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300 dark:hover:text-red-300 disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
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
              <button
                type="button"
                disabled={isSubmittingConfig}
                onClick={() => setShowPlanConfigDrawer(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={isBusy || isSubmittingConfig}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-800 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 disabled:opacity-60 min-h-[40px]"
              >
                {(isBusy || isSubmittingConfig) && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isBusy || isSubmittingConfig
                  ? 'Program Oluşturuluyor...'
                  : 'Kaydet ve Haftalık Programı Oluştur'}
              </button>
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
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
          >
            <div className="h-[2px] w-full bg-sky-500" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2 id="edit-block-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Çalışma Bloğunu Düzenle
              </h2>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingBlock(null)}
                aria-label="Düzenleme penceresini kapat"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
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
                <button
                  type="button"
                  disabled={isSavingEdit}
                  onClick={() => setEditingBlock(null)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
                >
                  {isSavingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {isSavingEdit ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </button>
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
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
          >
            <div className="h-[2px] w-full shrink-0 bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="add-block-drawer-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Bugün İçin Yeni Çalışma Bloğu Ekle
              </h2>
              <button
                type="button"
                disabled={isSubmittingBlock}
                onClick={() => setShowAddForm(false)}
                aria-label="Blok ekleme çekmecesini kapat"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:bg-[#1a2230] dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 p-5">
              <div className="flex flex-col gap-2 rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs dark:border-sky-500/35 dark:bg-[#102538]">
                <span className="text-sky-950 dark:text-sky-100 leading-relaxed">
                  <strong className="font-semibold">Dikkat Röntgeni Önerisi:</strong>{' '}
                  {idealBlockRecommendation.bannerText}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSureDk(idealBlockRecommendation.sureDk);
                    setRecommendedMolaDk(idealBlockRecommendation.molaDk);
                  }}
                  className="min-h-[36px] self-start rounded-lg bg-sky-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-900"
                >
                  Öneriyi Uygula ({idealBlockRecommendation.sureDk} dk)
                </button>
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
              <button
                type="button"
                disabled={isSubmittingBlock}
                onClick={() => setShowAddForm(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:hover:bg-[#1a2230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={isSubmittingBlock}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60"
              >
                {isSubmittingBlock && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isSubmittingBlock ? 'Kaydediliyor...' : 'Bloğu Kaydet'}
              </button>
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
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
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
              <button
                type="button"
                onClick={() => setActiveStatusDetail(null)}
                aria-label="Detay penceresini kapat"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:bg-[#1a2230] dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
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
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFilter('week');
                        setActiveStatusDetail(null);
                      }}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:bg-[#1a2230]"
                    >
                      Tüm Haftayı Gör
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStatusDetail(null);
                        setShowAddForm(true);
                      }}
                      className="min-h-[38px] rounded-lg bg-sky-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
                    >
                      + Tek Blok Ekle
                    </button>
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
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStatusDetail(null);
                          onOpenCurriculum();
                        }}
                        className="min-h-[38px] rounded-lg bg-sky-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
                      >
                        Müfredat Haritasına Git
                      </button>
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
                    <button
                      type="button"
                      onClick={() => {
                        setShowExamForm((v) => !v);
                        setExamFormError(null);
                      }}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                    >
                      {showExamForm ? 'Vazgeç' : '+ Sınav Tarihi Ekle'}
                    </button>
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
                        <button
                          type="submit"
                          className="min-h-[38px] rounded-lg bg-sky-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 shrink-0"
                        >
                          Ekle
                        </button>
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
                                <button
                                  type="button"
                                  disabled={isSubmittingBlock}
                                  onClick={() =>
                                    void handleQuickSubjectBlock(
                                      ev.dersAdi,
                                      `Sınav Haftası Hazırlığı: ${ev.baslik}`
                                    )
                                  }
                                  className="min-h-[32px] text-[11px] font-semibold text-sky-800 hover:underline dark:text-sky-300"
                                >
                                  + Blok
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteExamEvent(ev.id)}
                                  aria-label={`${ev.baslik} tarihini sil`}
                                  className="min-h-[32px] text-[11px] text-slate-500 hover:text-red-700 dark:text-slate-400"
                                >
                                  Sil
                                </button>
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

      <DailyCheckinModal
        isOpen={showDailyCheckinModal}
        existingCheckin={todayCheckin}
        onDismissToday={handleDismissDailyCheckin}
        onSaveCheckin={handleSaveDailyCheckin}
      />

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
        energyScore={todayCheckin?.energyScore ?? 3}
        onClose={() => setMicroStartBlock(null)}
        onLaunchFullFocus={(blk, customMin) => {
          setMicroStartBlock(null);
          onStartFocus({
            ...blk,
            sureDk: customMin ?? blk.sureDk,
          });
        }}
      />
    </div>
  );
}
