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
  Pencil,
  Play,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AcademicToolkitState,
  AutopilotPlanSlot,
  CoachFeedback,
  CoachLog,
  CurriculumTopicStatus,
  ExamCalendarEvent,
  FocusSession,
  MiniQuizResult,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  ParentGoalContract,
  StudyBlock,
  SubjectPreference,
  TrialExamType,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import {
  CURRICULUM_CATALOG,
  buildPrintableScheduleHtml,
  buildSmartBoostFromAcademicState,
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
import {
  CurriculumProgressSection,
  MistakeBoxSection,
  TrialExamsSection,
} from './AcademicToolkitViews';
import { AutopilotModal } from './AutopilotModal';
import { ContractRewardBar } from './ContractRewardBar';
import { FocusXrayCard } from './FocusXrayCard';
import { TimePicker24h } from './TimePicker24h';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import type { NudgeCopyResult } from '../utils/phase4Features';

type PlannerSectionTab = 'schedule' | 'exams' | 'mistakes' | 'curriculum';

interface WeeklyPlannerViewProps {
  profile: UserProfile;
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
  onAddTrialExam: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
  }) => void;
  onDeleteTrialExam: (examId: string) => void;
  onUpdateTargetNet?: (hedefNet: number | null) => void;
  onAddMistakeCard: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    zorlukSeviyesi?: MistakeDifficulty;
    ipucu?: string | null;
    notMetni: string;
    gorselUrl?: string | null;
  }) => void;
  onExtractMistakeCard?: (params: {
    mediaMimeType?: string | null;
    mediaBase64?: string | null;
    hintText?: string;
    fileName?: string;
  }) => Promise<MistakeExtractionResult>;
  onAdvanceMistakeCard: (cardId: string) => void;
  onDeleteMistakeCard: (cardId: string) => void;
  onScheduleMistakeReview: (cardId: string) => Promise<void>;
  onGenerateMiniQuiz?: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  hasActiveAiProvider?: boolean;
  onUpdateCurriculumStatus: (topicId: string, status: CurriculumTopicStatus) => void;
  onAddExamEvent: (input: Omit<ExamCalendarEvent, 'id'>) => void;
  onDeleteExamEvent: (eventId: string) => void;
  remindersSupported?: boolean;
  remindersEnabled?: boolean;
  reminderPermission?: NotificationPermission;
  reminderAlertsCount?: number;
  nudgePreview?: NudgeCopyResult | null;
  onToggleReminders?: () => Promise<{ ok: boolean; reason?: string }>;
  onSendSampleNudge?: () => Promise<{ ok: boolean; message: string }>;
}

type FilterMode = 'today' | 'week' | 'completed';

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
  onAddTrialExam,
  onDeleteTrialExam,
  onUpdateTargetNet,
  onAddMistakeCard,
  onExtractMistakeCard,
  onAdvanceMistakeCard,
  onDeleteMistakeCard,
  onScheduleMistakeReview,
  onGenerateMiniQuiz,
  hasActiveAiProvider = false,
  onUpdateCurriculumStatus,
  onAddExamEvent,
  onDeleteExamEvent,
  remindersSupported = false,
  remindersEnabled = false,
  reminderPermission = 'default',
  reminderAlertsCount = 0,
  nudgePreview = null,
  onToggleReminders,
  onSendSampleNudge,
}: WeeklyPlannerViewProps) {
  const initialAvail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const configSectionRef = useRef<HTMLFormElement>(null);
  const addBlockFormRef = useRef<HTMLFormElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [sectionTab, setSectionTab] = useState<PlannerSectionTab>('schedule');
  const [filter, setFilter] = useState<FilterMode>('week');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAutopilotModal, setShowAutopilotModal] = useState(false);
  const [isApplyingAutopilot, setIsApplyingAutopilot] = useState(false);
  const [recommendedMolaDk, setRecommendedMolaDk] = useState<number | null>(null);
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
      configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToConfigTrigger]);

  // Faz 2.3: "Tek Blok Ekle" açıldığında formu görünüm merkezine kaydır
  useEffect(() => {
    if (!showAddForm) return;
    const raf = window.requestAnimationFrame(() => {
      addBlockFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const firstInput = document.getElementById('manual-ders');
      firstInput?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [showAddForm]);

  const scrollToPlanConfig = () => {
    configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      configLockRef.current = false;
      setIsSubmittingConfig(false);
    }
  };

  const todayKey = toDayKey(new Date().toISOString());

  const showCoachBanner =
    latestCoachLog &&
    latestCoachLog.kullaniciTepkisi === null &&
    (latestCoachLog.tetikleyiciDurum === 'pasif_gun' || analysis.inactiveYesterday);

  const filteredBlocks = useMemo(() => {
    const sorted = [...blocks].sort(
      (a, b) =>
        new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );
    if (filter === 'today') {
      return sorted.filter((b) => toDayKey(b.baslangicZamani) === todayKey);
    }
    if (filter === 'completed') {
      return sorted.filter((b) => b.durum === 'tamamlandi');
    }
    return sorted;
  }, [blocks, filter, todayKey]);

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
      setSectionTab('schedule');
    } finally {
      addBlockLockRef.current = false;
      setIsSubmittingBlock(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Başlık ve aksiyon özeti */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Haftalık Çalışma Programı
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              aria-expanded={showExportMenu}
              aria-haspopup="menu"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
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
          {sectionTab === 'schedule' && (
            <>
              {onApplyAutopilotPlan && (
                <button
                  type="button"
                  onClick={() => setShowAutopilotModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 active:bg-emerald-200 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-950/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Haftayı Yeniden Dengele (AI Otopilot)
                </button>
              )}
              <button
                type="button"
                aria-expanded={showAddForm}
                onClick={() => setShowAddForm((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                  showAddForm
                    ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950 dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:active:bg-sky-200'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-[#171e2b]'
                }`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {showAddForm ? 'Formu Kapat' : 'Tek Blok Ekle'}
              </button>
              <button
                type="button"
                onClick={scrollToPlanConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Haftalık Program Oluştur
              </button>
            </>
          )}
        </div>
      </div>

      {/* Programım Alt Bölümleri (Tek tıkla geçiş) */}
      <div
        role="tablist"
        aria-label="Program ve Akademik Araçlar"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 dark:border-[#1f2633] dark:bg-[#0d1017] print:hidden"
      >
        {(
          [
            { id: 'schedule', label: `Haftalık Program (${blocks.length})` },
            { id: 'exams', label: `Deneme & Net (${academicState.trialExams.length})` },
            {
              id: 'mistakes',
              label:
                dueMistakesCount > 0
                  ? `Yanlış Kutusu (${dueMistakesCount} Tekrar)`
                  : `Yanlış Kutusu (${academicState.mistakeCards.length})`,
            },
            { id: 'curriculum', label: 'Müfredat Haritası' },
          ] as Array<{ id: PlannerSectionTab; label: string }>
        ).map((tab) => {
          const active = sectionTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                active
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sınav Geri Sayım ve Yazılı Haftası Şeridi */}
      <section
        aria-label="Sınav takvimi ve geri sayım"
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#1f2633] dark:bg-[#11161f] print:hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Sınav Takvimi &amp; Geri Sayım
            </h2>
            {examCountdown.isExamWeekActive && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                Sınav Haftası Modu Aktif
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onToggleReminders && (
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
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  remindersEnabled
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200'
                }`}
              >
                {remindersEnabled ? (
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {remindersEnabled ? 'Hatırlatıcılar Açık' : 'Hatırlatıcıları Aç'}
                {reminderAlertsCount > 0 && ` (${reminderAlertsCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowExamForm((v) => !v);
                setExamFormError(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              {showExamForm ? 'Vazgeç' : '+ Yazılı / Deneme Tarihi Ekle'}
            </button>
          </div>
        </div>
        {showReminderExplain && !remindersEnabled && onToggleReminders && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs space-y-2 dark:border-sky-500/35 dark:bg-sky-950/25">
            <p className="font-semibold text-sky-950 dark:text-sky-200">
              Akıllı Hatırlatma Bildirimleri Nasıl Çalışır?
            </p>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              İzin verdiğinde tarayıcı ve PWA altyapısı üzerinden çalışma bloğundan 15 dakika önce enerji durumuna duyarlı, yargılamayan nazik hatırlatmalar alırsın. İstediğin an tek tıkla kapatabilirsin.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReminderExplain(false)}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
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
                className="min-h-[36px] rounded-lg bg-sky-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
              >
                İzin Ver ve Hatırlatıcıları Aç
              </button>
            </div>
          </div>
        )}
        {nudgePreview && (
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="min-w-0">
              <span className="font-semibold text-sky-800 dark:text-sky-300">
                15 Dk Öncesi Akıllı Hatırlatma:{' '}
              </span>
              <span className="text-slate-700 dark:text-slate-300">
                {nudgePreview.body}
              </span>
            </div>
            {onSendSampleNudge && (
              <button
                type="button"
                onClick={() => {
                  void onSendSampleNudge().then((res) => {
                    setReminderNotice(res.message);
                  });
                }}
                className="min-h-[36px] shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200"
              >
                Hatırlatmayı Önizle
              </button>
            )}
          </div>
        )}
        {reminderNotice && (
          <p className="text-xs text-amber-800 dark:text-amber-300" role="status">
            {reminderNotice}
          </p>
        )}

        {showExamForm && (
          <form
            noValidate
            onSubmit={handleAddSchoolExam}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-12 md:items-end dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            {examFormError && (
              <p role="alert" className="md:col-span-12 text-xs font-medium text-red-700 dark:text-red-300">
                {examFormError}
              </p>
            )}
            <div className="md:col-span-4">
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
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="cal-subject" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Ders
              </label>
              <input
                id="cal-subject"
                type="text"
                value={newExamSubject}
                onChange={(e) => setNewExamSubject(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="cal-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Tarih
              </label>
              <input
                id="cal-date"
                type="date"
                value={newExamDate}
                onChange={(e) => setNewExamDate(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2 flex gap-2">
              <select
                aria-label="Sınav türü"
                value={newExamType}
                onChange={(e) => setNewExamType(e.target.value as 'okul_yazilisi' | 'deneme')}
                className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
              >
                <option value="okul_yazilisi">Yazılı</option>
                <option value="deneme">Deneme</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 shrink-0"
              >
                Ekle
              </button>
            </div>
          </form>
        )}

        {examCountdown.items.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
            Yaklaşan yazılı veya deneme kaydı bulunmuyor. Yukarıdan yeni bir sınav tarihi ekleyebilirsin.
          </p>
        ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {examCountdown.items.slice(0, 3).map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-400">
                    {ev.dersAdi} · {ev.tarih}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                    {ev.baslik}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-amber-700 dark:text-amber-400 shrink-0">
                  {ev.daysLeft === 0 ? 'Bugün' : `${ev.daysLeft} gün`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                {ev.tur !== 'resmi_sinav' ? (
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
                      className="min-h-[40px] inline-flex items-center text-[11px] font-semibold text-sky-800 hover:underline dark:text-sky-300 disabled:opacity-50"
                    >
                      + Tekrar Bloğu Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExamEvent(ev.id)}
                      aria-label={`${ev.baslik} tarihini sil`}
                      className="min-h-[40px] inline-flex items-center px-1 text-[11px] text-slate-500 hover:text-red-700 dark:text-slate-400"
                    >
                      Kaldır
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Resmî hedef takvimi
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {sectionTab === 'exams' && (
        <TrialExamsSection
          exams={academicState.trialExams}
          hedefNet={academicState.hedefNet}
          onUpdateTargetNet={onUpdateTargetNet}
          onAddExam={onAddTrialExam}
          onDeleteExam={onDeleteTrialExam}
          onBoostSubjectBlock={(sub) =>
            handleQuickSubjectBlock(sub, `Deneme Analizi Güçlendirme: ${sub}`)
          }
        />
      )}

      {sectionTab === 'mistakes' && (
        <MistakeBoxSection
          cards={academicState.mistakeCards}
          hasActiveAiProvider={hasActiveAiProvider}
          onAddCard={onAddMistakeCard}
          onExtractFromMedia={onExtractMistakeCard}
          onAdvanceStage={onAdvanceMistakeCard}
          onDeleteCard={onDeleteMistakeCard}
          onScheduleReview={async (cardId) => {
            await onScheduleMistakeReview(cardId);
            setSectionTab('schedule');
          }}
          onGenerateMiniQuiz={onGenerateMiniQuiz}
        />
      )}

      {sectionTab === 'curriculum' && (
        <CurriculumProgressSection
          statusMap={academicState.curriculumStatus}
          sinifDuzeyi={profile.sinifDuzeyi}
          hedefSinav={profile.hedefSinav}
          onUpdateStatus={onUpdateCurriculumStatus}
          onAddTopicBlock={(sub, topic) => handleQuickSubjectBlock(sub, topic)}
        />
      )}

      {sectionTab === 'schedule' && (
        <>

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

      {/* 4 sütunlu yalın KPI şeridi */}
      <section
        aria-label="Haftalık özet metrikleri"
        className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-4"
      >
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan Blok</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {blocks.filter((b) => b.durum === 'tamamlandi').length} / {blocks.length}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Son 7 Gün Odak</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {analysis.totalFocusedMinutes} dk
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Günlük Hedef</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {profile.gunlukHedefDk} dk
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Dikkat Uyarısı</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {analysis.totalDistractionWarnings} kez
          </p>
        </div>
      </section>

      {/* Özellik 4 & 3: Sözleşme Ödül İlerleme Çubuğu ve Kişisel Dikkat Röntgeni */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ContractRewardBar
          goalContract={goalContract}
          totalFocusedMinutes={analysis.totalFocusedMinutes}
          gunlukHedefDk={profile.gunlukHedefDk}
          compact
        />
        <FocusXrayCard sessions={sessions} blocks={blocks} compact />
      </div>

      {/* Manuel tek blok ekleme formu */}
      {showAddForm && (
        <form
          ref={addBlockFormRef}
          id="manual-add-block-form"
          noValidate
          onSubmit={handleAddSubmit}
          className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Bugün İçin Yeni Çalışma Bloğu Ekle
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 text-xs dark:border-sky-500/35 dark:bg-[#102538]">
            <span className="text-sky-950 dark:text-sky-100">
              <strong className="font-semibold">Dikkat Röntgeni Önerisi:</strong>{' '}
              {idealBlockRecommendation.bannerText}
            </span>
            <button
              type="button"
              onClick={() => {
                setSureDk(idealBlockRecommendation.sureDk);
                setRecommendedMolaDk(idealBlockRecommendation.molaDk);
              }}
              className="min-h-[34px] shrink-0 rounded-md bg-sky-800 px-3 py-1 text-[11px] font-semibold text-white hover:bg-sky-900"
            >
              Öneriyi Uygula ({idealBlockRecommendation.sureDk} dk)
            </button>
          </div>
          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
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
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                placeholder="Örn: Matematik"
              />
            </div>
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
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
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
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              >
                <option value="">Serbest konu yaz</option>
                {CURRICULUM_CATALOG.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.dersAdi} · {item.konu}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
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
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                placeholder="Örn: Türev tekrar"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:hover:bg-[#161c28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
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
      )}

      {/* Segmente filtre düğmeleri */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Blok görünüm filtresi"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
        >
          {(
            [
              { id: 'week', label: 'Tüm Hafta' },
              { id: 'today', label: 'Bugün' },
              { id: 'completed', label: 'Tamamlananlar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] rounded-full px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                filter === tab.id
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
          {filteredBlocks.length} çalışma bloğu listeleniyor
        </p>
      </div>

      {/* Çalışma blokları listesi */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Bu görünümde henüz çalışma bloğu yok
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Aşağıdaki &quot;Haftalık Program Oluştur&quot; alanından yerel kural motoruyla otomatik program üretebilir veya tek bir çalışma bloğu ekleyebilirsin.
          </p>
          <button
            type="button"
            onClick={scrollToPlanConfig}
            className="mt-5 min-h-[40px] rounded-lg bg-sky-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            Program Oluştur
          </button>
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
                  const sourceLabel =
                    block.kaynak === 'ai_oneri'
                      ? 'AI Koç Önerisi'
                      : block.kaynak === 'ogretmen'
                      ? 'Öğretmen Ataması'
                      : block.kaynak === 'manuel'
                      ? 'Manuel'
                      : 'Kural Motoru';

                  return (
                    <div
                      key={block.blockId}
                      className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                            {block.dersAdi}
                          </h3>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              isDone
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isDone && (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isDone ? 'Tamamlandı' : 'Bekliyor'}
                          </span>
                        </div>

                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {block.konuNotu || 'Konu çalışması ve soru çözümü'}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          <span>{formatTime24h(block.baslangicZamani)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{block.sureDk} dk çalışma</span>
                          <span aria-hidden="true">·</span>
                          <span>{block.molaDk} dk mola</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{sourceLabel}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onStartFocus(block)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            Odaklan
                          </button>
                        )}
                        {onUpdateBlock && (
                          <button
                            type="button"
                            onClick={() => openEditModal(block)}
                            aria-label={`${block.dersAdi} bloğunu düzenle`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:bg-[#161c28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[40px]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Düzenle
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deletingBlockId === block.blockId}
                          onClick={() => setPendingDeleteBlock(block)}
                          aria-label={`${block.dersAdi} bloğunu sil`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-red-800 dark:border-[#252d3d] dark:text-slate-300 dark:hover:bg-[#161c28] dark:hover:text-red-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 min-h-[40px] min-w-[40px] disabled:opacity-50"
                        >
                          {deletingBlockId === block.blockId ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Haftalık Müsaitlik Penceresi ve Dersler ve Haftalık Saat Hedefleri */}
      <form
        id="planner-config-section"
        ref={configSectionRef}
        noValidate
        onSubmit={handlePlanConfigSubmit}
        className="scroll-mt-24 space-y-6 pt-2"
      >
        {planConfigError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
          >
            {planConfigError}
          </div>
        )}

        {/* Müsait gün ve saatler */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Haftalık Program Oluştur
          </h2>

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

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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

        {/* Dersler ve dikkat dağıtıcı siteler */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Dersler ve Haftalık Saat Hedefleri
            </h2>
            <button
              type="button"
              onClick={addSubject}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Ders Ekle
            </button>
          </div>

          <div className="space-y-3">
            {dersler.map((subj, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                <div className="md:col-span-5">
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
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  />
                </div>
                <div className="md:col-span-3">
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
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  />
                </div>
                <div className="md:col-span-3">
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
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  >
                    <option value="yuksek">Yüksek</option>
                    <option value="orta">Orta</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label={`${subj.dersAdi} dersini kaldır`}
                    onClick={() => removeSubject(idx)}
                    disabled={dersler.length <= 1}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 hover:text-red-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300 dark:hover:text-red-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-40"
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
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

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isBusy || isSubmittingConfig}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-sky-800 px-6 py-3 text-sm font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60 min-h-[44px]"
          >
            {(isBusy || isSubmittingConfig) && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {isBusy || isSubmittingConfig
              ? 'Program Oluşturuluyor...'
              : 'Kaydet ve Haftalık Programı Oluştur'}
          </button>
        </div>
      </form>
        </>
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
    </div>
  );
}
