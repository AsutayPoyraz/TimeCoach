// src/components/ParentDashboardView.tsx
// Veli rolü ana ekranı: A3 Odak oturumu kapatma onay istekleri (canlı WebSocket),
// 6 haneli davet koduyla öğrenci bağlama ve haftalık ilerleme özeti.

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Award,
  BarChart3,
  BellRing,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CalendarOff,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileSignature,
  FileText,
  Gift,
  GraduationCap,
  HeartHandshake,
  History,
  Layers,
  Link2,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  Printer,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  FamilyBusyWindow,
  FocusApprovalRequest,
  ParentAutonomyLevel,
  ParentGoalContract,
  ParentStudentSummary,
  ParentTeacherMessage,
  UserProfile,
} from '../types/timecoach';
import { toYmdLocal } from '../utils/academicFeatures';
import { buildParentTimeOfDayDistractionAnalysis } from '../utils/coachingSuite2';
import { HomePeaceBoundaryCard, ParentWeeklyMirrorCard } from './FamilyAndTeacherExtras';
import { MonthlyPortfolioCard } from './MonthlyPortfolioCard';
import { WebPushSettingsCard } from './AdvancedSuiteTools';
import { DataHygieneAndBackupCard } from './DataHygieneBackupCard';
import {
  SchoolVsTrialCorrelationCard,
  WeekendRhythmCard,
} from './ParentTeacherExpansionTools';
import {
  ParentExamPrepChecklistCard,
  TermReflectionCard,
} from './ParentTeacherExpansionNextTools';
import { resolveEffectiveWeeklyGoal } from '../utils/crossRoleSync';
import {
  buildParentPrintableReportHtml,
  computeParentPrintableReport,
  parseTeacherGoalProposalMessage,
} from '../utils/jointGoalReport';
import {
  classifyParentBlockStatus,
  summarizeParentBlocks,
} from '../utils/metrics';
import {
  formatApprovalCountdown,
  getApprovalTimeoutRemainingMs,
  resolveApprovalStudentName,
} from '../utils/parentSync';
import { buildParentDailyFocusTrend } from '../utils/phase3Features';
import {
  AUTONOMY_LEVEL_CONFIG,
  buildParentCoachingCards,
  computeFamilyMilestones,
  findFamilyBusyConflicts,
} from '../utils/roleEnhancements';
import { validateGoalContractInput } from '../utils/smartFeatures';
import {
  ExamWeekHomePlanCard,
  ParentAppointmentCard,
  ParentMultiChildOverviewCard,
  ParentWeeklyDigestToggle,
  PositiveMilestoneCalendarCard,
} from './ParentPowerTools';
import { formatDateTime24h, formatTime24h } from '../utils/timeFormat';
import { getUserXpBalance, sendParentCheer } from '../lib/v2Service';
import { KvkkRightsPanel } from './KvkkRightsPanel';
import { ParentTrustDigestCard } from './ParentTrustDigestCard';
import { QuickCheerBar } from './QuickCheerBar';
import { RewardPoolManager } from './RewardPoolManager';
import { TimePicker24h } from './TimePicker24h';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';
import { BurnoutEarlyWarningCard } from './QualityEnhancements';
import { CollapsibleToolCard } from './CollapsibleToolCard';
import { type ParentOverviewTab } from '../utils/uiSimplify';
import {
  ParentSituationGuideCard,
  UnifiedTeacherMeetingsCard,
} from './ParentTeacherPack11Tools';
import { ParentEmpathyChallengeCard } from './RoleWowTools';
import {
  UiDensityPreferenceCard,
  WeeklyDigestNewsletterCard,
} from './SharedPack11Tools';

export type ParentDashboardSection =
  | 'overview'
  | 'schedule'
  | 'academic'
  | 'approvals'
  | 'contract'
  | 'announcements'
  | 'profile';

interface ParentDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  activeSection?: ParentDashboardSection;
  linkedStudents: ParentStudentSummary[];
  selectedStudentId?: number | null;
  onSelectStudentId?: (studentId: number) => void;
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory?: FocusApprovalRequest[];
  parentTeacherMessages?: ParentTeacherMessage[];
  requireParentFocusApproval?: boolean;
  onToggleRequireParentFocusApproval?: (enabled: boolean) => void;
  autonomyLevel?: ParentAutonomyLevel;
  onChangeAutonomyLevel?: (level: ParentAutonomyLevel) => void;
  familyBusyWindows?: FamilyBusyWindow[];
  onUpdateFamilyBusyWindows?: (windows: FamilyBusyWindow[]) => void;
  celebratedMilestoneIds?: string[];
  onCelebrateMilestone?: (
    milestoneId: string,
    milestoneTitle: string,
    studentId: number,
    customMessage?: string
  ) => void;
  isBusy: boolean;
  onRedeemCode: (code: string) => Promise<void>;
  onUnlinkStudent?: (baglantiId: number) => Promise<void>;
  onResolveFocusApproval: (
    istekId: number,
    decision: 'onaylandi' | 'reddedildi',
    veliNotu?: string
  ) => Promise<void>;
  onApproveRecoveryPlan?: (input: {
    ogrenciUserId: number;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
  }) => Promise<void>;
  onDeliverContractReward?: (ogrenciUserId: number) => Promise<void>;
  onResetDemo: () => void;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSaveGoalContract?: (input: {
    ogrenciUserId: number;
    haftalikOdakHedefDk?: number;
    haftalikBlokHedef?: number;
    ogrenciNotu?: string;
    veliNotu?: string;
    ogrenciOnayi?: boolean;
    veliOnayi?: boolean;
    odulHedefi?: string | null;
    odulTeslimEdildi?: boolean;
  }) => Promise<ParentGoalContract>;
  onSendParentTeacherMessage?: (params: {
    ogrenciUserId?: number | null;
    ogrenciAdSoyad?: string | null;
    baslik?: string | null;
    icerik: string;
  }) => Promise<void>;
  onOpenAcademic?: () => void;
}

const TIME_FORMATTER = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function ParentDashboardView({
  profile,
  authMode,
  activeSection = 'overview',
  linkedStudents,
  selectedStudentId,
  onSelectStudentId,
  pendingFocusApprovals,
  approvalHistory = [],
  parentTeacherMessages = [],
  requireParentFocusApproval = false,
  onToggleRequireParentFocusApproval,
  autonomyLevel,
  onChangeAutonomyLevel,
  familyBusyWindows = [],
  onUpdateFamilyBusyWindows,
  celebratedMilestoneIds = [],
  onCelebrateMilestone,
  isBusy,
  onRedeemCode,
  onUnlinkStudent,
  onResolveFocusApproval,
  onApproveRecoveryPlan,
  onDeliverContractReward,
  onResetDemo,
  onExportData,
  onDeleteAccount,
  onSaveGoalContract,
  onSendParentTeacherMessage,
  onOpenAcademic,
}: ParentDashboardViewProps) {
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [noteByRequestId, setNoteByRequestId] = useState<Record<number, string>>({});
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<number | null>(
    () => selectedStudentId ?? linkedStudents[0]?.ogrenciUserId ?? null
  );
  const [confirmUnlinkBaglantiId, setConfirmUnlinkBaglantiId] = useState<number | null>(null);
  const [unlinkingBaglantiId, setUnlinkingBaglantiId] = useState<number | null>(null);
  const [messageTitle, setMessageTitle] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messageSuccess, setMessageSuccess] = useState<string | null>(null);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [applyingProposalMsgId, setApplyingProposalMsgId] = useState<number | null>(null);
  const [proposalBannerNotice, setProposalBannerNotice] = useState<string | null>(null);
  const [proposalBannerError, setProposalBannerError] = useState<string | null>(null);
  const [overviewTab, setOverviewTab] = useState<ParentOverviewTab>('daily');
  const redeemLockRef = useRef(false);
  const resolveLockRef = useRef(false);
  const unlinkLockRef = useRef(false);
  const messageLockRef = useRef(false);

  const pendingApprovals = pendingFocusApprovals.filter((r) => r.durum === 'bekliyor');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (pendingApprovals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [pendingApprovals.length]);

  const resolvedApprovalHistory = useMemo(
    () =>
      approvalHistory
        .filter(
          (r) =>
            r.durum === 'onaylandi' ||
            r.durum === 'reddedildi' ||
            r.durum === 'zaman_asimi'
        )
        .sort(
          (a, b) =>
            new Date(b.yanitlanmaZamani || b.createdAt).getTime() -
            new Date(a.yanitlanmaZamani || a.createdAt).getTime()
        ),
    [approvalHistory]
  );

  useEffect(() => {
    if (selectedStudentId !== undefined && selectedStudentId !== null) {
      setActiveStudentId(selectedStudentId);
    }
  }, [selectedStudentId]);

  useEffect(() => {
    if (linkedStudents.length === 0) {
      setActiveStudentId(null);
      return;
    }
    if (!linkedStudents.some((s) => s.ogrenciUserId === activeStudentId)) {
      const nextId = linkedStudents[0].ogrenciUserId;
      setActiveStudentId(nextId);
      onSelectStudentId?.(nextId);
    }
  }, [activeStudentId, linkedStudents, onSelectStudentId]);

  const activeStudent = useMemo(
    () =>
      linkedStudents.find((s) => s.ogrenciUserId === activeStudentId) ??
      linkedStudents[0] ??
      null,
    [linkedStudents, activeStudentId]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (redeemLockRef.current || isRedeeming || isBusy) return;
    setLocalError(null);
    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setLocalError('Lütfen öğrenciden aldığınız 6 haneli sayısal kodu girin.');
      return;
    }
    redeemLockRef.current = true;
    setIsRedeeming(true);
    try {
      await onRedeemCode(trimmed);
      setCode('');
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Bağlantı kodu doğrulanamadı.'
      );
    } finally {
      redeemLockRef.current = false;
      setIsRedeeming(false);
    }
  };

  const handleUnlinkSafe = async (baglantiId: number) => {
    if (!onUnlinkStudent || unlinkLockRef.current) return;
    setActionError(null);
    unlinkLockRef.current = true;
    setUnlinkingBaglantiId(baglantiId);
    try {
      await onUnlinkStudent(baglantiId);
      setConfirmUnlinkBaglantiId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Öğrenci bağlantısı kaldırılamadı.');
    } finally {
      unlinkLockRef.current = false;
      setUnlinkingBaglantiId(null);
    }
  };

  const handleResolveSafe = async (
    istekId: number,
    decision: 'onaylandi' | 'reddedildi',
    veliNotu?: string
  ) => {
    if (resolveLockRef.current || resolvingId !== null) return;
    setActionError(null);
    resolveLockRef.current = true;
    setResolvingId(istekId);
    try {
      await onResolveFocusApproval(istekId, decision, veliNotu);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Onay yanıtı kaydedilemedi.');
    } finally {
      resolveLockRef.current = false;
      setResolvingId(null);
    }
  };

  const handleSendTeacherMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSendParentTeacherMessage || messageLockRef.current || isSendingMessage) return;
    setMessageError(null);
    setMessageSuccess(null);
    const trimmedBody = messageBody.trim();
    if (trimmedBody.length < 3) {
      setMessageError('Lütfen öğretmene iletilecek en az 3 karakterlik bir mesaj yazın.');
      return;
    }
    messageLockRef.current = true;
    setIsSendingMessage(true);
    try {
      await onSendParentTeacherMessage({
        ogrenciUserId: activeStudent?.ogrenciUserId ?? null,
        ogrenciAdSoyad: activeStudent?.adSoyad ?? null,
        baslik: messageTitle.trim() || null,
        icerik: trimmedBody,
      });
      setMessageTitle('');
      setMessageBody('');
      setMessageSuccess('Mesajınız öğretmenin bildirim kutusuna iletildi.');
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      messageLockRef.current = false;
      setIsSendingMessage(false);
    }
  };

  const sectionTitle =
    activeSection === 'schedule'
      ? 'Haftalık Program & Telafi'
      : activeSection === 'academic'
      ? 'Deneme & Müfredat İlerlemesi'
      : activeSection === 'approvals'
      ? 'Odak Oturumu Onayları'
      : activeSection === 'contract'
      ? 'Haftalık Sözleşme & Ödüller'
      : activeSection === 'announcements'
      ? 'Sınıf Duyuruları & İletişim'
      : activeSection === 'profile'
      ? 'Profilim & Bağlantı Yönetimi'
      : 'Genel Bakış & Öğrenci İlerlemesi';

  const renderStudentSelector = (allowUnlink: boolean) => {
    if (linkedStudents.length === 0 || !activeStudent) return null;
    return (
      <div className="tc-glass-panel space-y-3 rounded-2xl px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mr-1">
              <Users className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Bağlı Öğrenciler ({linkedStudents.length}):
            </span>
            <GlassSegmentedControl<string>
              ariaLabel="Bağlı öğrenci seçici"
              roleMode="tablist"
              layout="wrap"
              size="sm"
              value={String(activeStudent.ogrenciUserId)}
              onChange={(val) => {
                const nextId = Number(val);
                setActiveStudentId(nextId);
                onSelectStudentId?.(nextId);
                setConfirmUnlinkBaglantiId(null);
              }}
              options={linkedStudents.map((student) => ({
                id: String(student.ogrenciUserId),
                label: student.adSoyad,
              }))}
            />
          </div>

          {allowUnlink && onUnlinkStudent && (
            <div className="flex items-center gap-2">
              {confirmUnlinkBaglantiId === activeStudent.baglantiId ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                    Bağlantıyı kaldır?
                  </span>
                  <GlassActionButton
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={unlinkingBaglantiId === activeStudent.baglantiId}
                    onClick={() => void handleUnlinkSafe(activeStudent.baglantiId)}
                  >
                    {unlinkingBaglantiId === activeStudent.baglantiId ? 'Kaldırılıyor...' : 'Evet, Kaldır'}
                  </GlassActionButton>
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmUnlinkBaglantiId(null)}
                  >
                    Vazgeç
                  </GlassActionButton>
                </div>
              ) : (
                <GlassActionButton
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmUnlinkBaglantiId(activeStudent.baglantiId)}
                >
                  <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                  Bağlantıyı Kaldır
                </GlassActionButton>
              )}
            </div>
          )}
        </div>

        {/* Çoklu Çocuk Kıyaslamasız Hızlı Geçiş Özeti (#7) */}
        {linkedStudents.length > 1 && (
          <div
            data-testid="parent-multi-child-quick-strip"
            className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#1f2633]"
          >
            {linkedStudents.map((st) => {
              const isSelected = st.ogrenciUserId === activeStudent.ogrenciUserId;
              const pendingCount = pendingApprovals.filter(
                (req) => req.ogrenciUserId === st.ogrenciUserId
              ).length;
              return (
                <button
                  key={`quick-st-${st.ogrenciUserId}`}
                  type="button"
                  onClick={() => {
                    setActiveStudentId(st.ogrenciUserId);
                    onSelectStudentId?.(st.ogrenciUserId);
                    setConfirmUnlinkBaglantiId(null);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-sky-600 bg-sky-50/80 text-slate-900 dark:border-sky-400 dark:bg-[#102538] dark:text-white'
                      : 'border-slate-200 bg-white/80 text-slate-700 hover:border-sky-300 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{st.adSoyad}</p>
                    <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                      {st.sinifDuzeyi} · Haftalık hedef %{st.haftalikHedefTamamlanmaYuzdesi}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono-tabular text-[11px] font-semibold ${
                      pendingCount > 0
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {pendingCount > 0 ? `${pendingCount} bekleyen onay` : 'Onay yok'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderStudentLinkerCard = () => (
    <section className="tc-glass-panel rounded-2xl p-6 space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            6 Haneli Veli Bağlantı Kodu ile Öğrenci Ekle
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Öğrenci, kendi hesabındaki Profilim sayfasından 15 dakika geçerli 6 haneli tek kullanımlık bağlantı kodunu üretip sizinle paylaşır.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 shrink-0">
          <label htmlFor="parent-invite-code" className="sr-only">
            6 haneli bağlantı kodu
          </label>
          <input
            id="parent-invite-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              if (localError) setLocalError(null);
            }}
            placeholder="123456"
            className="w-36 min-h-[40px] rounded-full border border-slate-300 bg-white/85 px-3 py-2 text-center font-mono-tabular text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d]/85 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
          />
          <GlassActionButton
            type="submit"
            variant="sky"
            size="md"
            disabled={isBusy || isRedeeming}
          >
            {isRedeeming ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isRedeeming ? 'Bağlanıyor...' : 'Öğrenciyi Bağla'}
          </GlassActionButton>
        </form>
      </div>

      {localError && (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {localError}
        </p>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/75 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d]/70 dark:text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <span>
          Gizlilik ilkesi gereği şifre paylaşımı yerine tek kullanımlık davet kodu kullanılır. Veli panelinde yalnızca haftalık çalışma bloklarının durumu, odak onayları ve süre özetleri gösterilir; öğrencinin AI Koç mesajları gizli tutulur.
        </span>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-400">
            {profile.adSoyad} · Veli Hesabı
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {sectionTitle}
          </h1>
        </div>

        {activeSection === 'profile' && authMode === 'demo' && (
          <GlassActionButton
            type="button"
            variant="secondary"
            size="md"
            onClick={onResetDemo}
          >
            Demo Verisini Sıfırla
          </GlassActionButton>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
        >
          {actionError}
        </div>
      )}

      {pendingApprovals.length > 0 && activeSection !== 'approvals' && (
        <section
          role="alert"
          aria-live="assertive"
          data-testid="parent-live-approval-alert"
          className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 space-y-3 shadow-sm dark:border-amber-500/45 dark:bg-amber-950/35"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                Anlık Oturum Onay İsteği ({pendingApprovals.length})
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-200/70 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Soru Yedeğine Kalan: {formatApprovalCountdown(getApprovalTimeoutRemainingMs(pendingApprovals[0].createdAt, nowMs))}
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingApprovals.map((req) => {
              const remainingMs = getApprovalTimeoutRemainingMs(req.createdAt, nowMs);
              return (
                <div
                  key={`live-alert-${req.istekId}`}
                  className="flex flex-col gap-3 rounded-lg border border-amber-200/90 bg-white/85 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-[#0d1017]/90"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {resolveApprovalStudentName(req, linkedStudents)} · {req.dersAdi || 'Odak Bloğu'}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                      Hedef: {req.hedefSureDk} dk · Geçen: {req.gerceklesenSure} dk · Kalan süre:{' '}
                      {formatApprovalCountdown(remainingMs)}
                    </p>
                    {req.kesintiNedeni && (
                      <p className="text-[11px] text-slate-700 dark:text-slate-200">
                        Not: {req.kesintiNedeni}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <GlassActionButton
                      type="button"
                      variant="emerald"
                      size="sm"
                      disabled={resolvingId === req.istekId}
                      onClick={() =>
                        void handleResolveSafe(
                          req.istekId,
                          'onaylandi',
                          noteByRequestId[req.istekId]
                        )
                      }
                    >
                      {resolvingId === req.istekId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Onayla ve Oturumu Bitir
                    </GlassActionButton>
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={resolvingId === req.istekId}
                      onClick={() =>
                        void handleResolveSafe(
                          req.istekId,
                          'reddedildi',
                          noteByRequestId[req.istekId]
                        )
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reddet
                    </GlassActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeSection === 'overview' && (
        <>
          {linkedStudents.length === 0 || !activeStudent ? (
            <div className="space-y-6">
              {renderStudentLinkerCard()}
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Henüz bağlı bir öğrenci bulunmuyor
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Yukarıdaki alana öğrencinizden aldığınız 6 haneli davet kodunu girerek haftalık program özetini takip etmeye başlayabilirsiniz.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <GlassSegmentedControl<ParentOverviewTab>
                  ariaLabel="Veli genel bakış kategorileri"
                  roleMode="tablist"
                  layout="wrap"
                  value={overviewTab}
                  onChange={setOverviewTab}
                  options={[
                    { id: 'daily', label: 'Günlük Özet' },
                    { id: 'empathy', label: 'Ev İklimi & Empati' },
                    { id: 'reports', label: 'Rapor & Portfolyo' },
                  ]}
                />
                {linkedStudents.length > 1 && renderStudentSelector(false)}
              </div>

              {overviewTab === 'daily' && (
                <div className="space-y-4">
                  {linkedStudents.length > 1 && (
                    <ParentMultiChildOverviewCard
                      students={linkedStudents}
                      activeStudentId={activeStudentId}
                      onSelectStudent={(nextId) => {
                        setActiveStudentId(nextId);
                        onSelectStudentId?.(nextId);
                      }}
                    />
                  )}
                  <ParentStudentCard
                    key={`overview-${activeStudent.baglantiId}`}
                    student={activeStudent}
                    parentId={profile.id}
                    parentName={profile.adSoyad}
                    section="overview"
                    familyBusyWindows={familyBusyWindows}
                    celebratedMilestoneIds={celebratedMilestoneIds}
                    onCelebrateMilestone={onCelebrateMilestone}
                    onSaveGoalContract={onSaveGoalContract}
                    onApproveRecoveryPlan={onApproveRecoveryPlan}
                    onDeliverContractReward={onDeliverContractReward}
                    onOpenAcademic={onOpenAcademic}
                  />
                  <ParentTrustDigestCard
                    student={activeStudent}
                    goalContract={activeStudent.goalContract}
                    preferEdge={authMode === 'supabase'}
                  />
                  <CollapsibleToolCard
                    title="Tükenmişlik & Aşırı Yük Erken Uyarısı"
                    summary={`${activeStudent.adSoyad} için haftalık tempo ve dinlenme dengesi özeti.`}
                    icon={<Activity className="h-4 w-4" />}
                  >
                    <BurnoutEarlyWarningCard
                      sessions={[]}
                      blocks={activeStudent.haftalikBloklar.map((b) => ({
                        blockId: b.blockId,
                        userId: activeStudent.ogrenciUserId,
                        dersAdi: b.dersAdi,
                        konuNotu: null,
                        baslangicZamani: b.baslangicZamani,
                        sureDk: b.sureDk,
                        molaDk: 10,
                        durum: b.durum,
                        kaynak: 'manuel',
                      }))}
                      viewerRole="veli"
                    />
                  </CollapsibleToolCard>
                </div>
              )}

              {overviewTab === 'empathy' && (
                <div className="space-y-4">
                  <ParentEmpathyChallengeCard
                    studentName={activeStudent.adSoyad}
                    studentUserId={activeStudent.ogrenciUserId}
                    onSendSupportMessage={onSendParentTeacherMessage}
                  />
                  <CollapsibleToolCard
                    title="Duruma Özel İletişim Rehberi"
                    summary="Deneme düştüğünde veya motivasyon azaldığında baskısız destek cümleleri."
                    badge="Rehber"
                    icon={<HeartHandshake className="h-4 w-4" />}
                  >
                    <ParentSituationGuideCard userKey={profile.uid} />
                  </CollapsibleToolCard>
                  <CollapsibleToolCard
                    title="Ev Huzuru Sınırları & Hafta Sonu Ritmi"
                    summary="Evdeki çalışma saatlerini ve hafta sonu dinlenme dengesini koru."
                    icon={<ShieldCheck className="h-4 w-4" />}
                  >
                    <div className="space-y-4">
                      <HomePeaceBoundaryCard
                        key={String(activeStudent.ogrenciUserId)}
                        studentKey={String(activeStudent.ogrenciUserId)}
                        studentName={activeStudent.adSoyad}
                      />
                      <WeekendRhythmCard studentKey={String(activeStudent.ogrenciUserId)} />
                    </div>
                  </CollapsibleToolCard>
                  <CollapsibleToolCard
                    title="Pozitif Kilometre Taşları Takvimi"
                    summary="Tamamlanan oturum ve istikrar başarılarını birlikte kutlayın."
                    icon={<Trophy className="h-4 w-4" />}
                  >
                    <PositiveMilestoneCalendarCard
                      blocks={activeStudent.haftalikBloklar.map((b) => ({
                        blockId: b.blockId,
                        userId: activeStudent.ogrenciUserId,
                        dersAdi: b.dersAdi,
                        konuNotu: null,
                        baslangicZamani: b.baslangicZamani,
                        sureDk: b.sureDk,
                        molaDk: 10,
                        durum: b.durum,
                        kaynak: 'kural_motoru' as const,
                      }))}
                      sessions={[]}
                    />
                  </CollapsibleToolCard>
                </div>
              )}

              {overviewTab === 'reports' && (
                <div className="space-y-4">
                  <WeeklyDigestNewsletterCard
                    userKey={`${profile.uid}_${activeStudent.ogrenciUserId}`}
                    role="veli"
                    displayName={activeStudent.adSoyad}
                    completedMinutes={activeStudent.toplamOdakDakika}
                    completedBlocks={
                      activeStudent.haftalikBloklar.filter(
                        (b) => b.durum === 'tamamlandi' || b.durum === 'kurtarildi'
                      ).length
                    }
                    totalBlocks={activeStudent.haftalikBloklar.length}
                    latestNet={activeStudent.sonDenemeOzeti?.toplamNet ?? null}
                  />
                  <CollapsibleToolCard
                    title="Okul Yazılıları & Deneme İlişkisi + Veli Aynası"
                    summary="Okul notları ile deneme netleri arasındaki dengeyi ve haftalık ebeveyn notunu gör."
                    icon={<BarChart3 className="h-4 w-4" />}
                  >
                    <div className="space-y-4">
                      <SchoolVsTrialCorrelationCard
                        studentUid={String(activeStudent.ogrenciUserId)}
                        fallbackStudentUids={
                          authMode === 'demo' && activeStudent.ogrenciUserId === 1
                            ? ['demo-ogrenci-uid']
                            : undefined
                        }
                        exams={
                          activeStudent.sonDenemeOzeti
                            ? [
                                {
                                  id: 'parent-latest-exam',
                                  sinavAdi: activeStudent.sonDenemeOzeti.sinavAdi,
                                  sinavTipi: activeStudent.sonDenemeOzeti.sinavTipi,
                                  tarih: activeStudent.sonDenemeOzeti.tarih,
                                  dersSonuclari: [],
                                  toplamNet: activeStudent.sonDenemeOzeti.toplamNet,
                                  createdAt: activeStudent.sonDenemeOzeti.tarih,
                                },
                              ]
                            : []
                        }
                      />
                      <ParentWeeklyMirrorCard parentUid={profile.uid} />
                    </div>
                  </CollapsibleToolCard>
                  <CollapsibleToolCard
                    title="Aylık Gelişim Portfolyosu & Dönem Değerlendirmesi"
                    summary="Yazdırılabilir aylık özet portfolyosu ve dönem sonu ortak değerlendirme."
                    icon={<FileText className="h-4 w-4" />}
                  >
                    <div className="space-y-4">
                      <TermReflectionCard userKey={`${profile.uid}_${activeStudent.ogrenciUserId}`} />
                      <MonthlyPortfolioCard
                        profile={{
                          adSoyad: activeStudent.adSoyad,
                          hedefSinav: activeStudent.hedefSinav,
                        }}
                        blocks={activeStudent.haftalikBloklar.map((b) => ({
                          blockId: b.blockId,
                          userId: activeStudent.ogrenciUserId,
                          dersAdi: b.dersAdi,
                          konuNotu: null,
                          baslangicZamani: b.baslangicZamani,
                          sureDk: b.sureDk,
                          molaDk: 10,
                          durum: b.durum,
                          kaynak: 'kural_motoru' as const,
                        }))}
                        sessions={
                          activeStudent.toplamOdakDakika > 0
                            ? [
                                {
                                  sessionId: 0,
                                  blockId: 0,
                                  userId: activeStudent.ogrenciUserId,
                                  hedefSureDk: activeStudent.toplamOdakDakika,
                                  gerceklesenSure: activeStudent.toplamOdakDakika,
                                  gerceklesenSaniye: activeStudent.toplamOdakDakika * 60,
                                  engellenenUygulamaSayisi: activeStudent.toplamDikkatUyarisi ?? 0,
                                  kesintiNedeni: null,
                                  veliOnayDurumu: 'onaylandi' as const,
                                  baslangicZamani: new Date().toISOString(),
                                  bitisZamani: new Date().toISOString(),
                                },
                              ]
                            : []
                        }
                        academicState={{
                          trialExams: activeStudent.sonDenemeOzeti
                            ? [
                                {
                                  id: 'latest',
                                  sinavAdi: activeStudent.sonDenemeOzeti.sinavAdi,
                                  sinavTipi: activeStudent.sonDenemeOzeti.sinavTipi,
                                  tarih: activeStudent.sonDenemeOzeti.tarih,
                                  dersSonuclari: [],
                                  toplamNet: activeStudent.sonDenemeOzeti.toplamNet,
                                  createdAt: new Date(activeStudent.sonDenemeOzeti.tarih).toISOString(),
                                },
                              ]
                            : [],
                          mistakeCards: [],
                          examEvents: [],
                          curriculumStatus: {},
                          hedefNet: activeStudent.sonDenemeOzeti?.hedefNet ?? null,
                        }}
                      />
                      <ParentWeeklyDigestToggle
                        userUid={profile.uid}
                        studentSummaryLine={`${activeStudent.adSoyad}: ${activeStudent.toplamOdakDakika} dk odak, ${activeStudent.tamamlananOturumSayisi} oturum tamamlandı.`}
                      />
                    </div>
                  </CollapsibleToolCard>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {activeSection === 'schedule' && (
        <>
          {linkedStudents.length === 0 || !activeStudent ? (
            <div className="space-y-6">
              {renderStudentLinkerCard()}
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
                Haftalık program ve telafi önerilerini görmek için 6 haneli davet koduyla bir öğrenci bağlayın.
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {linkedStudents.length > 1 && renderStudentSelector(false)}
              <ParentStudentCard
                key={`schedule-${activeStudent.baglantiId}`}
                student={activeStudent}
                parentId={profile.id}
                parentName={profile.adSoyad}
                section="schedule"
                familyBusyWindows={familyBusyWindows}
                onUpdateFamilyBusyWindows={onUpdateFamilyBusyWindows}
                onSaveGoalContract={onSaveGoalContract}
                onApproveRecoveryPlan={onApproveRecoveryPlan}
                onDeliverContractReward={onDeliverContractReward}
              />
              <ExamWeekHomePlanCard
                userKey={`${profile.uid}_${activeStudent.ogrenciUserId}`}
                exams={(activeStudent.yaklasanSinavlar ?? []).map((e) => ({
                  title: e.baslik,
                  date: e.tarih,
                  subject: e.dersAdi,
                }))}
              />
              <ParentExamPrepChecklistCard
                userKey={`${profile.uid}_${activeStudent.ogrenciUserId}`}
              />
            </div>
          )}
        </>
      )}

      {activeSection === 'academic' && (
        <>
          {linkedStudents.length === 0 || !activeStudent ? (
            <div className="space-y-6">
              {renderStudentLinkerCard()}
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
                Deneme netleri ve müfredat ilerlemesini görmek için 6 haneli davet koduyla bir öğrenci bağlayın.
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {linkedStudents.length > 1 && renderStudentSelector(false)}
              <ParentStudentCard
                key={`academic-${activeStudent.baglantiId}`}
                student={activeStudent}
                parentId={profile.id}
                parentName={profile.adSoyad}
                section="academic"
                onSaveGoalContract={onSaveGoalContract}
                onApproveRecoveryPlan={onApproveRecoveryPlan}
                onDeliverContractReward={onDeliverContractReward}
              />
            </div>
          )}
        </>
      )}

      {activeSection === 'approvals' && (
        <div className="space-y-6">
          {/* Veli #5: Kademeli Özerklik / Güven Seviyesi Modu */}
          {(onChangeAutonomyLevel || onToggleRequireParentFocusApproval) && (
            <section
              aria-label="Kademeli özerklik ve güven seviyesi ayarı"
              className="tc-glass-panel rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Kademeli Özerklik &amp; Güven Seviyesi Modu
                  </h2>
                </div>
                <span className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                  {AUTONOMY_LEVEL_CONFIG[
                    autonomyLevel ?? (requireParentFocusApproval ? 'rehberli' : 'dengeli')
                  ].shortBadge}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Öğrencinizin çalışma istikrarına göre odak bitirme denetimini kademeli olarak esnetebilirsiniz. Seçilen seviye öğrencinin program panelinde de görünür.
              </p>

              {onChangeAutonomyLevel ? (
                <div className="grid gap-3 md:grid-cols-3">
                  {(['rehberli', 'dengeli', 'ozgur'] as ParentAutonomyLevel[]).map((lvl) => {
                    const cfg = AUTONOMY_LEVEL_CONFIG[lvl];
                    const activeLvl =
                      autonomyLevel ?? (requireParentFocusApproval ? 'rehberli' : 'dengeli');
                    const isSelected = activeLvl === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onChangeAutonomyLevel(lvl)}
                        className={`rounded-xl border p-4 text-left transition min-h-[44px] ${
                          isSelected
                            ? 'border-sky-600 bg-sky-50/80 ring-1 ring-sky-500/40 dark:border-sky-400 dark:bg-[#102538]'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-[#1f2633] dark:bg-[#0d1017] dark:hover:border-[#2c3547]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {cfg.label}
                          </span>
                          <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                            {isSelected ? 'Aktif' : 'Seç'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {cfg.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={requireParentFocusApproval}
                    onChange={(e) => onToggleRequireParentFocusApproval?.(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  <span>{requireParentFocusApproval ? 'Zorunlu Onay Açık' : 'Esnek Mod (Kapalı)'}</span>
                </label>
              )}
            </section>
          )}

          {/* A3: Odak Oturumu Kapatma Onay İstekleri */}
          <section
            aria-label="Bekleyen odak oturumu kapatma onayları"
            className="rounded-xl border border-amber-200 bg-white p-6 space-y-4 dark:border-amber-500/35 dark:bg-[#11161f]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Bekleyen Odak Oturumu Onay İstekleri ({pendingApprovals.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {requireParentFocusApproval
                  ? 'Onay açık: Erken kapatma ve tamamlamada veli yanıtı beklenir'
                  : 'Esnek mod aktif: Yalnızca gönüllü talepler burada görünür'}
              </span>
            </div>

            {pendingApprovals.length === 0 ? (
              <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                Şu anda öğrenciden gelen bekleyen bir odak kapatma isteği yok.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map((req) => (
                  <div
                    key={req.istekId}
                    className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3 dark:border-amber-500/30 dark:bg-amber-950/20"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {resolveApprovalStudentName(req, linkedStudents)} · {req.dersAdi || 'Odak Bloğu'}
                        </p>
                        <p className="mt-0.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                          Hedef: {req.hedefSureDk} dk · Geçen: {req.gerceklesenSure} dk · Dikkat uyarısı:{' '}
                          {req.engellenenUygulamaSayisi}
                        </p>
                        {req.kesintiNedeni && (
                          <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">
                            Öğrenci notu: {req.kesintiNedeni}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          {formatTime24h(req.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatApprovalCountdown(getApprovalTimeoutRemainingMs(req.createdAt, nowMs))}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={noteByRequestId[req.istekId] ?? ''}
                        onChange={(e) =>
                          setNoteByRequestId((prev) => ({
                            ...prev,
                            [req.istekId]: e.target.value,
                          }))
                        }
                        placeholder="İsteğe bağlı veli notu (ör. 10 dk daha devam edelim)"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <GlassActionButton
                          type="button"
                          variant="emerald"
                          size="md"
                          disabled={resolvingId === req.istekId}
                          onClick={() =>
                            void handleResolveSafe(
                              req.istekId,
                              'onaylandi',
                              noteByRequestId[req.istekId]
                            )
                          }
                        >
                          {resolvingId === req.istekId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Onayla ve Kaydet
                        </GlassActionButton>
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="md"
                          disabled={resolvingId === req.istekId}
                          onClick={() =>
                            void handleResolveSafe(
                              req.istekId,
                              'reddedildi',
                              noteByRequestId[req.istekId]
                            )
                          }
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Reddet (Devam Etsin)
                        </GlassActionButton>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Onay Geçmişi */}
          <section
            aria-label="Onay geçmişi"
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Onay Geçmişi ({resolvedApprovalHistory.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Verilen onay/ret kararları ve veli notları
              </span>
            </div>

            {resolvedApprovalHistory.length === 0 ? (
              <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                Henüz yanıtlanmış bir odak onay isteği bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                {resolvedApprovalHistory.map((item) => {
                  const isApproved = item.durum === 'onaylandi';
                  const isTimedOut = item.durum === 'zaman_asimi';
                  return (
                    <div
                      key={`hist-${item.istekId}`}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:bg-[#07090d]"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                              isApproved
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isTimedOut
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : isTimedOut ? (
                              <Clock className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isApproved
                              ? 'Onaylandı'
                              : isTimedOut
                              ? '5 Dk Zaman Aşımı'
                              : 'Reddedildi'}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {resolveApprovalStudentName(item, linkedStudents)} · {item.dersAdi || 'Odak Bloğu'}
                          </span>
                        </div>
                        <p className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          Gerçekleşen: {item.gerceklesenSure} dk / Hedef: {item.hedefSureDk} dk
                        </p>
                        <p className="text-slate-700 dark:text-slate-200">
                          <span className="font-semibold">Veli Notu:</span>{' '}
                          {item.veliNotu && item.veliNotu.trim().length > 0
                            ? item.veliNotu
                            : 'Veli notu eklenmedi'}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {formatDateTime24h(item.yanitlanmaZamani || item.createdAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeSection === 'contract' && (
        <div className="space-y-6">
          {activeStudent ? (
            <>
              {linkedStudents.length > 1 && renderStudentSelector(false)}
              <QuickCheerBar
                parentId={profile.id}
                studentId={activeStudent.ogrenciUserId}
                studentName={activeStudent.adSoyad}
              />
              <ParentStudentCard
                key={`contract-${activeStudent.baglantiId}`}
                student={activeStudent}
                parentId={profile.id}
                parentName={profile.adSoyad}
                section="contract"
                celebratedMilestoneIds={celebratedMilestoneIds}
                onCelebrateMilestone={onCelebrateMilestone}
                onSaveGoalContract={onSaveGoalContract}
                onApproveRecoveryPlan={onApproveRecoveryPlan}
                onDeliverContractReward={onDeliverContractReward}
              />
              <RewardPoolManager
                parentId={profile.id}
                studentId={activeStudent.ogrenciUserId}
                studentName={activeStudent.adSoyad}
              />
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
              Haftalık hedef sözleşmesini düzenlemek için Profilim veya Genel Bakış ekranından 6 haneli davet koduyla bir öğrenci bağlayın.
            </div>
          )}
        </div>
      )}

      {activeSection === 'announcements' && (
        <div className="space-y-6">
          {linkedStudents.length > 1 && renderStudentSelector(false)}

          {activeStudent && (
            <section
              aria-label="Öğretmen sınıf duyuruları"
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Öğretmen Sınıf Duyuruları · {activeStudent.adSoyad}
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {activeStudent.sinifDuyuruOzetleri?.length ?? 0} duyuru
                </span>
              </div>

              {(activeStudent.sinifDuyuruOzetleri?.length ?? 0) === 0 ? (
                <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                  Öğrencinin kayıtlı olduğu sınıflarda henüz paylaşılan bir öğretmen duyurusu yok.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeStudent.sinifDuyuruOzetleri?.map((d, idx) => (
                    <div
                      key={`${d.baslik}-${idx}`}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      <div>
                        <strong className="text-slate-900 dark:text-white">{d.baslik}</strong>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{d.icerik}</p>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {toYmdLocal(new Date(d.createdAt))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Veli ↔ Öğretmen Mesajlaşma / Bildirim Kutusu */}
          <section
            aria-label="Öğretmen ile mesajlaşma ve bildirim kutusu"
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Öğretmen ile Mesajlaşma &amp; Bildirim Kutusu ({parentTeacherMessages.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Devamsızlık, ödev ve haftalık çalışma takibi koordinasyonu
              </span>
            </div>

            {onSendParentTeacherMessage && (
              <form
                noValidate
                onSubmit={handleSendTeacherMessage}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="grid gap-2 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="parent-msg-title"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Konu (Opsiyonel)
                    </label>
                    <input
                      id="parent-msg-title"
                      type="text"
                      value={messageTitle}
                      onChange={(e) => setMessageTitle(e.target.value)}
                      placeholder="Örn: Haftalık Çalışma Durumu"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="parent-msg-body"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Öğretmene Mesaj{activeStudent ? ` (${activeStudent.adSoyad} hakkında)` : ''}
                    </label>
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                      <input
                        id="parent-msg-body"
                        type="text"
                        value={messageBody}
                        onChange={(e) => {
                          setMessageBody(e.target.value);
                          if (messageError) setMessageError(null);
                          if (messageSuccess) setMessageSuccess(null);
                        }}
                        placeholder="Örn: Bu hafta deneme sonrası eksik konular için ek blok planlayabilir miyiz?"
                        className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
                      />
                      <GlassActionButton
                        type="submit"
                        variant="sky"
                        size="md"
                        disabled={isSendingMessage}
                      >
                        {isSendingMessage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isSendingMessage ? 'Gönderiliyor...' : 'Öğretmene Gönder'}
                      </GlassActionButton>
                    </div>
                  </div>
                </div>
                {messageError && (
                  <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                    {messageError}
                  </p>
                )}
                {messageSuccess && (
                  <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                    {messageSuccess}
                  </p>
                )}
              </form>
            )}

            {proposalBannerNotice && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200"
              >
                {proposalBannerNotice}
              </p>
            )}
            {proposalBannerError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200"
              >
                {proposalBannerError}
              </p>
            )}

            {parentTeacherMessages.length === 0 ? (
              <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                Henüz öğretmenle paylaşılan bir mesaj bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                {parentTeacherMessages.map((msg) => {
                  const isFromTeacher = msg.gonderenRol === 'ogretmen';
                  const parsedProposal = parseTeacherGoalProposalMessage(msg);
                  const targetStudent =
                    (msg.ogrenciUserId
                      ? linkedStudents.find((s) => s.ogrenciUserId === msg.ogrenciUserId)
                      : null) ?? activeStudent;
                  return (
                    <div
                      key={msg.mesajId}
                      className="flex flex-col gap-2 px-4 py-3 text-xs dark:bg-[#07090d]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                              isFromTeacher
                                ? 'bg-sky-800 text-white'
                                : 'bg-emerald-800 text-white'
                            }`}
                          >
                            {isFromTeacher ? 'Öğretmen' : 'Veli'}
                          </span>
                          <strong className="text-slate-900 dark:text-white">
                            {msg.gonderenAdSoyad}
                          </strong>
                          {msg.ogrenciAdSoyad && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · Öğrenci: {msg.ogrenciAdSoyad}
                            </span>
                          )}
                          {msg.baslik && (
                            <span className="font-semibold text-sky-800 dark:text-sky-300">
                              · {msg.baslik}
                            </span>
                          )}
                        </div>
                        <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDateTime24h(msg.createdAt)}
                        </span>
                      </div>
                      <p className="leading-relaxed text-slate-700 dark:text-slate-200">
                        {parsedProposal ? parsedProposal.note : msg.icerik}
                      </p>
                      {parsedProposal && targetStudent && onSaveGoalContract && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/75 px-3 py-2 dark:border-sky-500/35 dark:bg-[#0f1b2b]">
                          <div className="font-mono-tabular text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                            Öğretmen Hedef Önerisi: {parsedProposal.haftalikOdakHedefDk} dk ·{' '}
                            {parsedProposal.haftalikBlokHedef} blok
                            {parsedProposal.odulHedefi ? ` · Ödül: ${parsedProposal.odulHedefi}` : ''}
                          </div>
                          <GlassActionButton
                            type="button"
                            variant="sky"
                            size="xs"
                            data-testid="apply-teacher-goal-proposal-btn"
                            disabled={applyingProposalMsgId === msg.mesajId}
                            onClick={async () => {
                              setProposalBannerNotice(null);
                              setProposalBannerError(null);
                              setApplyingProposalMsgId(msg.mesajId);
                              try {
                                await onSaveGoalContract({
                                  ogrenciUserId: targetStudent.ogrenciUserId,
                                  haftalikOdakHedefDk: parsedProposal.haftalikOdakHedefDk,
                                  haftalikBlokHedef: parsedProposal.haftalikBlokHedef,
                                  veliNotu: `Öğretmen Önerisi: ${parsedProposal.note}`,
                                  odulHedefi:
                                    parsedProposal.odulHedefi ??
                                    targetStudent.goalContract?.odulHedefi ??
                                    null,
                                  veliOnayi: true,
                                  ogrenciOnayi: false,
                                });
                                setProposalBannerNotice(
                                  `${targetStudent.adSoyad} için önerilen ortak hedef sözleşmeye uygulandı ve öğrenci onayına sunuldu.`
                                );
                              } catch (err) {
                                setProposalBannerError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Öğretmen hedef önerisi sözleşmeye uygulanamadı.'
                                );
                              } finally {
                                setApplyingProposalMsgId(null);
                              }
                            }}
                          >
                            {applyingProposalMsgId === msg.mesajId ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                            )}
                            Sözleşmeye Uygula &amp; Öğrenci Onayına Sun
                          </GlassActionButton>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <ParentAppointmentCard
            parentName={profile.adSoyad}
            studentId={activeStudent?.ogrenciUserId}
            studentName={activeStudent?.adSoyad ?? 'Bağlı Öğrenci'}
          />
          <UnifiedTeacherMeetingsCard
            userKey={`${profile.uid}_${activeStudent?.ogrenciUserId ?? 'genel'}`}
          />
        </div>
      )}

      {activeSection === 'profile' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Hesap Bilgileri
            </h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Ad Soyad</dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">{profile.adSoyad}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">E-posta</dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">{profile.email}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Rol / Mod</dt>
                <dd className="mt-1 font-semibold text-sky-800 dark:text-sky-300">
                  Veli
                </dd>
              </div>
            </dl>
          </section>

          {renderStudentLinkerCard()}
          {renderStudentSelector(true)}

          <UiDensityPreferenceCard userKey={profile.uid} />

          <WebPushSettingsCard authMode={authMode} />

          <DataHygieneAndBackupCard
            userKey={profile.uid}
            onExportBackup={onExportData}
          />

          <KvkkRightsPanel
            profile={profile}
            authMode={authMode}
            isBusy={isBusy}
            onExportData={onExportData}
            onDeleteAccount={onDeleteAccount}
          />
        </div>
      )}
    </div>
  );
}

function ParentStudentCard({
  student,
  parentId = 1,
  parentName = 'Veli',
  section = 'overview',
  familyBusyWindows = [],
  onUpdateFamilyBusyWindows,
  celebratedMilestoneIds = [],
  onCelebrateMilestone,
  onSaveGoalContract,
  onApproveRecoveryPlan,
  onDeliverContractReward,
  onOpenAcademic,
}: {
  student: ParentStudentSummary;
  parentId?: number;
  parentName?: string;
  section?: 'overview' | 'schedule' | 'academic' | 'contract';
  familyBusyWindows?: FamilyBusyWindow[];
  onUpdateFamilyBusyWindows?: (windows: FamilyBusyWindow[]) => void;
  celebratedMilestoneIds?: string[];
  onCelebrateMilestone?: (
    milestoneId: string,
    milestoneTitle: string,
    studentId: number,
    customMessage?: string
  ) => void;
  onSaveGoalContract?: (input: {
    ogrenciUserId: number;
    haftalikOdakHedefDk?: number;
    haftalikBlokHedef?: number;
    ogrenciNotu?: string;
    veliNotu?: string;
    ogrenciOnayi?: boolean;
    veliOnayi?: boolean;
    odulHedefi?: string | null;
    odulTeslimEdildi?: boolean;
  }) => Promise<ParentGoalContract>;
  onApproveRecoveryPlan?: (input: {
    ogrenciUserId: number;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
  }) => Promise<void>;
  onDeliverContractReward?: (ogrenciUserId: number) => Promise<void>;
  onOpenAcademic?: () => void;
}) {
  const counts = useMemo(
    () => summarizeParentBlocks({ blocks: student.haftalikBloklar }),
    [student.haftalikBloklar]
  );
  const [blockFilter, setBlockFilter] = useState<'all' | 'completed' | 'missed' | 'pending'>('all');
  const [showParentReportModal, setShowParentReportModal] = useState(false);
  const [sentCoachingIds, setSentCoachingIds] = useState<Record<string, boolean>>({});
  const [newWinDay, setNewWinDay] = useState<'all' | string>('all');
  const [newWinLabel, setNewWinLabel] = useState('');
  const [newWinStart, setNewWinStart] = useState('19:00');
  const [newWinEnd, setNewWinEnd] = useState('20:00');
  const [winError, setWinError] = useState<string | null>(null);

  const effectiveBusyWindows =
    familyBusyWindows.length > 0 ? familyBusyWindows : student.familyBusyWindows ?? [];
  const effectiveCelebratedIds =
    celebratedMilestoneIds.length > 0
      ? celebratedMilestoneIds
      : student.celebratedMilestoneIds ?? [];

  const coachingCards = useMemo(() => buildParentCoachingCards(student), [student]);
  const busyConflicts = useMemo(
    () => findFamilyBusyConflicts(student.haftalikBloklar, effectiveBusyWindows),
    [effectiveBusyWindows, student.haftalikBloklar]
  );

  const parentReportData = useMemo(
    () => computeParentPrintableReport({ student, parentName }),
    [parentName, student]
  );

  const initialContract = student.goalContract;
  const [contractGoalMin, setContractGoalMin] = useState<number>(
    initialContract?.haftalikOdakHedefDk ?? Math.max(120, student.gunlukHedefDk * 6)
  );
  const [contractGoalBlocks, setContractGoalBlocks] = useState<number>(
    initialContract?.haftalikBlokHedef ?? Math.max(6, counts.totalBlocks || 12)
  );
  const [contractParentNote, setContractParentNote] = useState<string>(
    initialContract?.veliNotu ?? ''
  );
  const [contractRewardGoal, setContractRewardGoal] = useState<string>(
    initialContract?.odulHedefi ?? 'Hafta sonu 2 saat serbest zaman / film keyfi'
  );
  const [contractParentApproved, setContractParentApproved] = useState<boolean>(
    initialContract?.veliOnayi ?? false
  );
  const [isSavingContract, setIsSavingContract] = useState(false);
  const [isDeliveringReward, setIsDeliveringReward] = useState(false);
  const [contractNotice, setContractNotice] = useState<string | null>(null);
  const [contractError, setContractError] = useState<string | null>(null);
  const contractLockRef = useRef(false);
  const rewardLockRef = useRef(false);

  // Önerilen Telafi Planı düzenleme / onaylama durumu
  const recoveryProposal = student.onerilenTelafiPlani ?? null;
  const [isEditingRecovery, setIsEditingRecovery] = useState(false);
  const [recDate, setRecDate] = useState(() =>
    recoveryProposal
      ? toYmdLocal(new Date(recoveryProposal.baslangicZamani))
      : toYmdLocal(new Date())
  );
  const [recTime, setRecTime] = useState(() =>
    recoveryProposal ? formatTime24h(recoveryProposal.baslangicZamani) : '14:00'
  );
  const [recSureDk, setRecSureDk] = useState<number>(recoveryProposal?.sureDk ?? 45);
  const [isApprovingRecovery, setIsApprovingRecovery] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const recoveryLockRef = useRef(false);

  useEffect(() => {
    if (recoveryProposal) {
      setRecDate(toYmdLocal(new Date(recoveryProposal.baslangicZamani)));
      setRecTime(formatTime24h(recoveryProposal.baslangicZamani));
      setRecSureDk(recoveryProposal.sureDk);
    }
  }, [
    recoveryProposal?.id,
    recoveryProposal?.baslangicZamani,
    recoveryProposal?.sureDk,
  ]);

  useEffect(() => {
    if (student.goalContract) {
      setContractGoalMin(student.goalContract.haftalikOdakHedefDk);
      setContractGoalBlocks(student.goalContract.haftalikBlokHedef);
      setContractParentNote(student.goalContract.veliNotu ?? '');
      if (student.goalContract.odulHedefi !== undefined && student.goalContract.odulHedefi !== null) {
        setContractRewardGoal(student.goalContract.odulHedefi);
      }
      setContractParentApproved(student.goalContract.veliOnayi);
    }
  }, [
    student.goalContract,
    student.goalContract?.haftalikOdakHedefDk,
    student.goalContract?.haftalikBlokHedef,
    student.goalContract?.veliNotu,
    student.goalContract?.odulHedefi,
    student.goalContract?.veliOnayi,
  ]);

  const haftalikHedefDk = resolveEffectiveWeeklyGoal({
    gunlukHedefDk: student.gunlukHedefDk,
    goalContract: student.goalContract,
  });
  const haftalikTamamlanmaPct = Math.min(
    100,
    Math.round((student.toplamOdakDakika / Math.max(1, haftalikHedefDk)) * 100)
  );

  const totalWarnings = student.toplamDikkatUyarisi ?? 0;
  const trend = student.dikkatTrendi ?? 'stabil';

  const handleDownloadWeeklyReport = () => {
    const html = buildParentPrintableReportHtml(parentReportData);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-veli-karne-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintParentReport = () => {
    if (typeof document === 'undefined') return;
    document.body.classList.add('tc-printing-parent-report');
    const cleanup = () => {
      document.body.classList.remove('tc-printing-parent-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const handleApproveRecovery = async (useEdited: boolean) => {
    if (!recoveryProposal || !onApproveRecoveryPlan || recoveryLockRef.current) return;
    setRecoveryError(null);
    setRecoveryNotice(null);

    let isoTarget = recoveryProposal.baslangicZamani;
    let duration = recoveryProposal.sureDk;
    if (useEdited) {
      const parsedDuration = Number(recSureDk);
      if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 120) {
        setRecoveryError('Telafi süresi 15 ile 120 dakika arasında olmalıdır.');
        return;
      }
      if (!recDate || !/^\d{4}-\d{2}-\d{2}$/.test(recDate)) {
        setRecoveryError('Lütfen geçerli bir tarih seçin.');
        return;
      }
      const [hh, mm] = recTime.split(':').map(Number);
      const dt = new Date(`${recDate}T00:00:00`);
      dt.setHours(Number.isFinite(hh) ? hh : 14, Number.isFinite(mm) ? mm : 0, 0, 0);
      if (Number.isNaN(dt.getTime())) {
        setRecoveryError('Lütfen geçerli bir tarih ve saat seçin.');
        return;
      }
      isoTarget = dt.toISOString();
      duration = Math.round(parsedDuration);
    }

    recoveryLockRef.current = true;
    setIsApprovingRecovery(true);
    try {
      await onApproveRecoveryPlan({
        ogrenciUserId: student.ogrenciUserId,
        dersAdi: recoveryProposal.dersAdi,
        konuNotu: recoveryProposal.konuNotu,
        baslangicZamani: isoTarget,
        sureDk: duration,
      });
      setIsEditingRecovery(false);
      setRecoveryNotice(`${recoveryProposal.dersAdi} telafi bloğu öğrencinin programına eklendi.`);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Telafi bloğu onaylanamadı.');
    } finally {
      recoveryLockRef.current = false;
      setIsApprovingRecovery(false);
    }
  };

  const saveContractInternal = async (proposeToStudent: boolean) => {
    if (!onSaveGoalContract || contractLockRef.current) return;
    setContractError(null);
    setContractNotice(null);
    const check = validateGoalContractInput({
      haftalikOdakHedefDk: contractGoalMin,
      haftalikBlokHedef: contractGoalBlocks,
      odulHedefi: contractRewardGoal,
    });
    if (!check.ok) {
      setContractError(check.error ?? 'Sözleşme alanlarını kontrol edin.');
      return;
    }

    const nextMin = Math.round(Number(contractGoalMin));
    const nextBlocks = Math.round(Number(contractGoalBlocks));
    const targetsChanged =
      !initialContract ||
      initialContract.haftalikOdakHedefDk !== nextMin ||
      initialContract.haftalikBlokHedef !== nextBlocks;

    contractLockRef.current = true;
    setIsSavingContract(true);
    try {
      await onSaveGoalContract({
        ogrenciUserId: student.ogrenciUserId,
        haftalikOdakHedefDk: nextMin,
        haftalikBlokHedef: nextBlocks,
        veliNotu: contractParentNote.trim(),
        odulHedefi: contractRewardGoal.trim() || null,
        veliOnayi: proposeToStudent ? true : contractParentApproved,
        ...(proposeToStudent || targetsChanged ? { ogrenciOnayi: false } : {}),
      });
      if (proposeToStudent) {
        setContractParentApproved(true);
      }
      setContractNotice(
        proposeToStudent
          ? 'Ortak hedef önerisi güncellendi ve öğrencinin programında onayına sunuldu.'
          : 'Haftalık hedef sözleşmesi ve ödül tanımı başarıyla güncellendi.'
      );
    } catch {
      setContractError('Sözleşme kaydedilemedi, lütfen tekrar deneyin.');
    } finally {
      contractLockRef.current = false;
      setIsSavingContract(false);
    }
  };

  const handleSaveContract = async (e: FormEvent) => {
    e.preventDefault();
    await saveContractInternal(false);
  };

  const isContractMutuallyApproved = Boolean(
    initialContract?.veliOnayi && initialContract?.ogrenciOnayi
  );

  const handleDeliverRewardSafe = async () => {
    if (!onDeliverContractReward || rewardLockRef.current || isDeliveringReward) return;
    if (!isContractMutuallyApproved) {
      setContractError(
        'Ödül teslimi için sözleşmenin önce hem veli hem de öğrenci tarafından onaylanması gerekir.'
      );
      return;
    }
    setContractError(null);
    setContractNotice(null);
    rewardLockRef.current = true;
    setIsDeliveringReward(true);
    try {
      await onDeliverContractReward(student.ogrenciUserId);
      setContractNotice('Ödül teslimi onaylandı ve öğrenci paneline yansıtıldı!');
    } catch (err) {
      setContractError(err instanceof Error ? err.message : 'Ödül teslimi kaydedilemedi.');
    } finally {
      rewardLockRef.current = false;
      setIsDeliveringReward(false);
    }
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {student.adSoyad}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {student.sinifDuzeyi} · {student.hedefSinav} · Günlük Hedef: {student.gunlukHedefDk} dk
          </p>
        </div>
        {section === 'overview' && (
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
              Toplam {counts.totalBlocks} çalışma bloğu
            </span>
            <GlassActionButton
              type="button"
              variant="secondary"
              size="sm"
              data-testid="open-parent-report-btn"
              onClick={() => setShowParentReportModal(true)}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Gelişim Karnesi (PDF)
            </GlassActionButton>
          </div>
        )}
        {section === 'academic' && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <GlassActionButton
              type="button"
              variant="secondary"
              size="sm"
              data-testid="open-parent-report-btn"
              onClick={() => setShowParentReportModal(true)}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Gelişim Karnesi (PDF)
            </GlassActionButton>
            <GlassActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDownloadWeeklyReport}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Haftalık Karne İndir
            </GlassActionButton>
            <GlassActionButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handlePrintParentReport}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Yazdır
            </GlassActionButton>
          </div>
        )}
      </div>

      {section === 'overview' && (
        <>
          {(() => {
            const urgentExam = (student.yaklasanSinavlar ?? []).find((e) => e.daysLeft <= 7);
            if (!urgentExam) return null;
            return (
              <div
                data-testid="parent-overview-exam-alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-500/35 dark:bg-amber-950/25"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    Yaklaşan Sınav: {urgentExam.baslik} ({urgentExam.dersAdi})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <span className="font-mono-tabular font-semibold text-amber-900 dark:text-amber-200">
                    {urgentExam.daysLeft === 0 ? 'Bugün' : `${urgentExam.daysLeft} gün kaldı`} · {urgentExam.hazirlikBlokSayisi} hazırlık bloğu
                  </span>
                  {onOpenAcademic && (
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={onOpenAcademic}
                    >
                      Sınav &amp; Hata Özeti
                    </GlassActionButton>
                  )}
                </div>
              </div>
            );
          })()}

      {/* 4 sütunlu özet metrikleri (tek doğruluk kaynağı: haftalikBloklar) */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-4">
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {counts.completed}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kaçırılan / Geciken</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-amber-700 dark:text-amber-400">
            {counts.missedOrDelayed}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bekleyen Blok</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Toplam Odak</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {student.toplamOdakDakika} dk
          </p>
        </div>
      </div>

      {/* Madde 10: Haftalık Hedef İlerlemesi ve Dikkat Trendi */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <CalendarCheck2 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Haftalık Odak Hedefi Tamamlanması
            </span>
            <span className="font-mono-tabular font-semibold text-sky-800 dark:text-sky-300">
              %{haftalikTamamlanmaPct}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-500"
              style={{ width: `${haftalikTamamlanmaPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            <span>Gerçekleşen: {student.toplamOdakDakika} dk</span>
            <span>Hedef: {haftalikHedefDk} dk</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Dikkat Uyarısı ve Ritim Trendi
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                trend === 'iyilesiyor'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : trend === 'artiyor'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-slate-200 text-slate-800 dark:bg-[#1f2633] dark:text-slate-200'
              }`}
            >
              {trend === 'iyilesiyor' ? (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              ) : trend === 'artiyor' ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {trend === 'iyilesiyor'
                ? 'İyileşiyor'
                : trend === 'artiyor'
                ? 'Artıyor (Dikkat)'
                : 'Stabil'}
            </span>
          </div>
          <p className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
            {totalWarnings} dikkat uyarısı{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              (Son 7 günlük odak oturumları toplamı)
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {trend === 'iyilesiyor'
              ? 'Öğrencinin dikkat dağınıklığı son oturumlarda belirgin şekilde azalmış.'
              : trend === 'artiyor'
              ? 'Son bloklarda sekme değiştirme sayısı artmış; çalışma ortamı düzeni önerilir.'
              : 'Çalışma oturumlarındaki dikkat uyarısı dengeli bir seyir izliyor.'}
          </p>
          {student.dikkatRontgeniOzeti && (
            <p className="flex items-start gap-1.5 rounded-lg border border-sky-200/80 bg-sky-50/70 px-2.5 py-2 text-[11px] font-medium text-sky-950 dark:border-sky-500/30 dark:bg-[#102538] dark:text-sky-100">
              <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
              <span>{student.dikkatRontgeniOzeti}</span>
            </p>
          )}
        </div>
      </div>

      {/* Faz 3: Günlük Odak Trendi ve 150 dk Günlük Hedef İlerleme Grafiği */}
      {(() => {
        const dailyGoalDk = student.gunlukHedefDk || 150;
        const dailyTrend =
          student.gunlukOdakTrendi && student.gunlukOdakTrendi.length > 0
            ? student.gunlukOdakTrendi
            : buildParentDailyFocusTrend({
                gunlukHedefDk: dailyGoalDk,
                blocks: student.haftalikBloklar,
                sessions: [],
              });
        const maxChartDk = Math.max(
          dailyGoalDk,
          ...dailyTrend.map((d) => Math.max(d.actualMinutes, d.plannedMinutes, d.targetMinutes)),
          60
        );
        const goalPctLine = Math.min(100, Math.round((dailyGoalDk / maxChartDk) * 100));
        const goalMetDays = dailyTrend.filter((d) => d.actualMinutes >= (d.targetMinutes || dailyGoalDk)).length;

        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Günlük Odak Trendi &amp; Hedef İlerlemesi ({dailyGoalDk} dk/gün)
                </h3>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {goalMetDays} / {dailyTrend.length} gün günlük hedefe ulaşıldı
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-7 gap-2">
                {dailyTrend.map((day) => (
                  <span
                    key={`val-${day.dateKey}`}
                    className="text-center font-mono-tabular text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {day.actualMinutes} dk
                  </span>
                ))}
              </div>

              <div className="relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-amber-600/80 dark:border-amber-400/75"
                  style={{ bottom: `${Math.min(92, Math.max(4, Math.round((goalPctLine / 100) * 92)))}px` }}
                />
                <div className="grid grid-cols-7 gap-2 items-end">
                  {dailyTrend.map((day) => {
                    const actualBarHeight = Math.max(
                      day.actualMinutes > 0 ? 8 : 2,
                      Math.round((day.actualMinutes / maxChartDk) * 90)
                    );
                    const plannedBarHeight = Math.max(
                      day.plannedMinutes > 0 ? 6 : 0,
                      Math.round((day.plannedMinutes / maxChartDk) * 90)
                    );
                    const hitTarget = day.actualMinutes >= (day.targetMinutes || dailyGoalDk);
                    return (
                      <div
                        key={day.dateKey}
                        className="flex h-24 w-full items-end justify-center gap-1 rounded-lg bg-white/80 px-1.5 pb-1 dark:bg-[#11161f]"
                        title={`${day.label}: Gerçekleşen ${day.actualMinutes} dk / Planlanan ${day.plannedMinutes} dk (Hedef ${day.targetMinutes} dk)`}
                      >
                        <div
                          className="w-2.5 rounded-t bg-slate-300 dark:bg-slate-600 transition-all"
                          style={{ height: `${plannedBarHeight}px` }}
                          aria-label={`${day.label} planlanan ${day.plannedMinutes} dakika`}
                        />
                        <div
                          className={`w-3.5 rounded-t transition-all ${
                            hitTarget
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-sky-600 dark:bg-sky-500'
                          }`}
                          style={{ height: `${actualBarHeight}px` }}
                          aria-label={`${day.label} gerçekleşen ${day.actualMinutes} dakika`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {dailyTrend.map((day) => (
                  <span
                    key={`lbl-${day.dateKey}`}
                    className="text-center text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    {day.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-sky-600 dark:bg-sky-500" aria-hidden="true" />
                Gerçekleşen Odak
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" aria-hidden="true" />
                Hedefe Ulaşan Gün (≥ {dailyGoalDk} dk)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
                Planlanan Süre
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t-2 border-dashed border-amber-500" aria-hidden="true" />
                Günlük Hedef Çizgisi ({dailyGoalDk} dk)
              </span>
            </div>
          </div>
        );
      })()}

      {/* Saat & Ders Bazlı Dikkat Denge Analizi (#6) */}
      {(() => {
        const balanceAnalysis = buildParentTimeOfDayDistractionAnalysis(student);
        return (
          <div
            data-testid="parent-time-of-day-balance"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Saat &amp; Ders Bazlı Dikkat Denge Analizi
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {balanceAnalysis.calmSummaryText}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {balanceAnalysis.buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-1 dark:border-[#252d3d] dark:bg-[#11161f]"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {bucket.label}
                  </p>
                  <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {bucket.rangeLabel}
                  </p>
                  <p className="font-mono-tabular text-xs font-bold text-sky-800 dark:text-sky-300">
                    {bucket.completedCount}/{bucket.plannedCount} blok · {bucket.focusMinutes} dk
                  </p>
                  <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400">
                    {bucket.distractionEvents} dikkat uyarısı
                  </p>
                </div>
              ))}
            </div>

            {balanceAnalysis.bySubject.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Ders Yoğunluğu:
                </span>
                {balanceAnalysis.bySubject.slice(0, 4).map((sb) => (
                  <span
                    key={sb.dersAdi}
                    className="font-mono-tabular rounded-lg border border-slate-200 bg-white px-2.5 py-1 dark:border-[#252d3d] dark:bg-[#11161f]"
                  >
                    {sb.dersAdi}: {sb.focusMinutes} dk · {sb.estimatedWarnings} uyarı
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Veli #4: Yargılamayan Veli İletişim Rehberi */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Yargılamayan Veli İletişim Rehberi
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Sinyale göre konuşma &amp; destek önerileri
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {coachingCards.map((card) => {
            const isSent = Boolean(sentCoachingIds[card.id]);
            return (
              <article
                key={card.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f]"
              >
                <div className="space-y-2">
                  <p className="font-semibold text-sky-800 dark:text-sky-300">
                    {card.signalLabel}
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-emerald-900 dark:text-emerald-200">
                      <span className="font-bold">Bunu Söyle: </span>
                      {card.sayThis}
                    </p>
                    <p className="text-amber-900 dark:text-amber-200">
                      <span className="font-bold">Bundan Kaçın: </span>
                      {card.avoidThis}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {card.rationale}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <GlassActionButton
                    type="button"
                    variant={isSent ? 'emerald' : 'secondary'}
                    size="xs"
                    disabled={isSent}
                    onClick={() => {
                      sendParentCheer({
                        parentId,
                        studentId: student.ogrenciUserId,
                        badgeType: 'gurur_duydum',
                        message: card.suggestedCheerText,
                      });
                      setSentCoachingIds((prev) => ({ ...prev, [card.id]: true }));
                    }}
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    {isSent ? 'Tebrik Rozeti İletildi' : 'Tebrik Rozeti Olarak Gönder'}
                  </GlassActionButton>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Veli #7: Kilometre Taşı Kutlamaları + Son Öz-Değerlendirmeler */}
      {(() => {
        const dailyTrend =
          student.gunlukOdakTrendi && student.gunlukOdakTrendi.length > 0
            ? student.gunlukOdakTrendi
            : buildParentDailyFocusTrend({
                gunlukHedefDk: student.gunlukHedefDk || 150,
                blocks: student.haftalikBloklar,
                sessions: [],
              });
        const frozenSet = new Set(student.restDayState?.frozenDates ?? []);
        let streakDays = 0;
        for (let i = dailyTrend.length - 1; i >= 0; i -= 1) {
          const d = dailyTrend[i];
          if (d.actualMinutes > 0) streakDays += 1;
          else if (frozenSet.has(d.dateKey)) continue;
          else if (i === dailyTrend.length - 1) continue;
          else break;
        }
        const xpTotal = getUserXpBalance(
          String(student.ogrenciUserId),
          Math.max(0, counts.completed * 50)
        );
        const milestones = computeFamilyMilestones({
          completedSessionsCount: counts.completed,
          weeklyTargetPct: haftalikTamamlanmaPct,
          xpTotal,
          streakDays,
          celebratedIds: effectiveCelebratedIds,
        });

        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Kilometre Taşı Kutlamaları
                </h3>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {milestones.filter((m) => m.achieved).length}/{milestones.length} kilometre taşına ulaşıldı
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {milestones.map((ms) => (
                <div
                  key={ms.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs ${
                    ms.achieved
                      ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/35 dark:bg-emerald-950/20'
                      : 'border-slate-200 bg-white dark:border-[#252d3d] dark:bg-[#11161f]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {ms.title}
                      </span>
                      <span className="font-mono-tabular text-[11px] font-bold text-sky-800 dark:text-sky-300">
                        {ms.progressText}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {ms.description}
                    </p>
                  </div>
                  {ms.achieved && onCelebrateMilestone && (
                    <div className="flex justify-end pt-1">
                      <GlassActionButton
                        type="button"
                        variant={ms.celebrated ? 'secondary' : 'emerald'}
                        size="xs"
                        disabled={ms.celebrated}
                        onClick={() =>
                          onCelebrateMilestone(ms.id, ms.title, student.ogrenciUserId)
                        }
                      >
                        <Award className="h-3 w-3" aria-hidden="true" />
                        {ms.celebrated ? 'Kutlandı' : 'Kutla & Mesaj Gönder'}
                      </GlassActionButton>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {student.recentReflections && student.recentReflections.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Son Odak Öz-Değerlendirmeleri
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Öğrencinin kendi kısa oturum notları
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {student.recentReflections.slice(0, 3).map((ref) => (
              <div
                key={ref.id}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f]"
              >
                <p className="font-semibold text-slate-900 dark:text-white">
                  {ref.dersAdi} ·{' '}
                  <span
                    className={
                      ref.rating === 'peki'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : ref.rating === 'tekrar'
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }
                  >
                    {ref.rating === 'peki'
                      ? 'Pekiştirdim'
                      : ref.rating === 'tekrar'
                      ? 'Tekrar Lazım'
                      : 'Zorlandım'}
                  </span>
                </p>
                {ref.note && (
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                    {ref.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

        </>
      )}

      {section === 'academic' && (
        <div className="space-y-6">
          {/* Son Deneme Özeti (varsa) */}
          {student.sonDenemeOzeti ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-2 dark:border-sky-500/30 dark:bg-[#0f1b2b]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900 dark:text-sky-200">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Son Deneme Sınavı Özeti
                </span>
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {student.sonDenemeOzeti.tarih}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <strong className="text-sm text-slate-900 dark:text-white">
                  {student.sonDenemeOzeti.sinavAdi} ({student.sonDenemeOzeti.sinavTipi})
                </strong>
                <span className="rounded bg-sky-100 px-2 py-0.5 font-mono-tabular text-xs font-bold text-sky-900 dark:bg-sky-900/60 dark:text-sky-200">
                  Toplam Net: {student.sonDenemeOzeti.toplamNet}
                </span>
                {student.sonDenemeOzeti.hedefNet && (
                  <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                    Hedef: {student.sonDenemeOzeti.hedefNet} Net
                  </span>
                )}
              </div>
              {student.sonDenemeOzeti.zayifDers && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Geliştirme alanı:{' '}
                  <span className="font-semibold text-amber-800 dark:text-amber-300">
                    {student.sonDenemeOzeti.zayifDers}
                  </span>{' '}
                  (Haftalık programda otomatik ağırlıklandırılmıştır).
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
              Henüz öğrenci tarafından kaydedilmiş bir deneme sınavı bulunmuyor.
            </p>
          )}

          {/* Müfredat İlerlemesi (%) — Salt-Okunur */}
          {student.mufredatOzeti ? (
            <div
              aria-label="Müfredat ilerlemesi özeti"
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  <GraduationCap className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  Müfredat İlerlemesi (%) · {student.mufredatOzeti.trackLabel}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-sky-800 dark:text-sky-300">
                  %{student.mufredatOzeti.genelYuzde} ({student.mufredatOzeti.tamamlananKonu}/
                  {student.mufredatOzeti.toplamKonu} konu)
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                  style={{ width: `${student.mufredatOzeti.genelYuzde}%` }}
                />
              </div>

              {student.mufredatOzeti.dersBazli.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {student.mufredatOzeti.dersBazli.map((subj) => (
                    <div
                      key={subj.dersAdi}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5 dark:border-[#252d3d] dark:bg-[#11161f]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {subj.dersAdi}
                        </span>
                        <span className="font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                          %{subj.yuzde}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
                        <div
                          className="h-full rounded-full bg-sky-600 dark:bg-sky-500"
                          style={{ width: `${subj.yuzde}%` }}
                        />
                      </div>
                      <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        Bitti: {subj.tamamlananKonu}/{subj.toplamKonu} · Çalışılıyor: {subj.calisilanKonu}
                        {subj.tekrarGerekliKonu > 0 ? ` · Tekrar: ${subj.tekrarGerekliKonu}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Salt-okunur görünüm: Öğrencinin kendi müfredat takip panelindeki konu durumu değişiklikleri anlık olarak buraya yansır.
              </p>
            </div>
          ) : (
            <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
              Müfredat konu takibi henüz oluşturulmamış.
            </p>
          )}

          {/* Yaklaşan Sınavlar & Hazırlık Durumu */}
          <section
            aria-label="Yaklaşan sınavlar ve hazırlık durumu"
            data-testid="parent-upcoming-exams"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                <CalendarClock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                Yaklaşan Sınavlar &amp; Hazırlık Durumu
              </span>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                {(student.yaklasanSinavlar ?? []).length} sınav kaydı
              </span>
            </div>

            {!student.yaklasanSinavlar || student.yaklasanSinavlar.length === 0 ? (
              <p className="rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-400">
                Önümüzdeki 60 gün için eklenmiş bir yazılı veya kurum denemesi bulunmuyor.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {student.yaklasanSinavlar.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {ev.baslik}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.dersAdi} · {ev.tarih} · {ev.hazirlikBlokSayisi} hazırlık bloğu
                      </p>
                    </div>
                    <span
                      className={`font-mono-tabular text-xs font-bold shrink-0 ${
                        ev.daysLeft <= 5
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-sky-800 dark:text-sky-300'
                      }`}
                    >
                      {ev.daysLeft === 0 ? 'Bugün' : `${ev.daysLeft} gün`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Yanlış Kutusu & Hata Eğilimi Özeti (Mahremiyet Korumalı) */}
          <section
            aria-label="Yanlış kutusu ve hata eğilimi özeti"
            data-testid="parent-mistake-pattern"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                <Layers className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                Yanlış Kutusu &amp; Hata Eğilimi Özeti
              </span>
              {student.hataPaternOzeti?.baskinNedenEtiketi && (
                <span className="font-mono-tabular text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Baskın Eğilim: {student.hataPaternOzeti.baskinNedenEtiketi} (%{student.hataPaternOzeti.baskinYuzde})
                </span>
              )}
            </div>

            {student.hataPaternOzeti ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-[#252d3d] dark:bg-[#11161f]">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Toplam Kayıt</p>
                    <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                      {student.hataPaternOzeti.toplamKart}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-[#252d3d] dark:bg-[#11161f]">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Tekrarı Gelen</p>
                    <p className="mt-0.5 font-mono-tabular text-lg font-bold text-amber-700 dark:text-amber-400">
                      {student.hataPaternOzeti.tekrariGelenKart}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-[#252d3d] dark:bg-[#11161f]">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Pekiştirilen</p>
                    <p className="mt-0.5 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {student.hataPaternOzeti.pekistirilenKart}
                    </p>
                  </div>
                </div>

                <p className="rounded-lg border border-sky-200/80 bg-sky-50/60 px-3.5 py-2.5 text-xs leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-[#102538] dark:text-sky-100">
                  <strong className="font-semibold">Evde Destek Önerisi: </strong>
                  {student.hataPaternOzeti.veliDestekOnerisi}
                  {student.hataPaternOzeti.enCokHataDersi
                    ? ` (En yoğun ders: ${student.hataPaternOzeti.enCokHataDersi})`
                    : ''}
                </p>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Mahremiyet koruması: Bireysel soru notları ve AI Koç sohbetleri veliye gösterilmez; yalnızca genel tekrar ve hata eğilimi paylaşılır.
                </p>
              </div>
            ) : (
              <p className="rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-400">
                Yanlış soru kutusu verisi henüz oluşmamış.
              </p>
            )}
          </section>
        </div>
      )}

      {section === 'schedule' && (
        <div className="space-y-6">
          {/* Veli #6: Çakışma Önleyici Aile Takvimi Penceresi */}
          <section
            aria-label="Aile takvimi meşguliyet pencereleri"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarOff className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Aile Takvimi Meşguliyet Pencereleri (Çakışma Önleyici)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Akşam yemeği, servis veya aile etkinlik saatlerinde yeni blok planlanmaz
              </span>
            </div>

            {onUpdateFamilyBusyWindows && (
              <div className="space-y-2.5">
                <div className="grid gap-2 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`busy-day-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Gün
                    </label>
                    <select
                      id={`busy-day-${student.ogrenciUserId}`}
                      value={newWinDay}
                      onChange={(e) => setNewWinDay(e.target.value)}
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    >
                      <option value="all">Her Gün</option>
                      <option value="0">Pazartesi</option>
                      <option value="1">Salı</option>
                      <option value="2">Çarşamba</option>
                      <option value="3">Perşembe</option>
                      <option value="4">Cuma</option>
                      <option value="5">Cumartesi</option>
                      <option value="6">Pazar</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor={`busy-label-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Etkinlik Adı
                    </label>
                    <input
                      id={`busy-label-${student.ogrenciUserId}`}
                      type="text"
                      value={newWinLabel}
                      onChange={(e) => {
                        setNewWinLabel(e.target.value);
                        if (winError) setWinError(null);
                      }}
                      placeholder="Örn: Aile Akşam Yemeği / Kurs"
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`busy-start-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Başlangıç
                    </label>
                    <input
                      id={`busy-start-${student.ogrenciUserId}`}
                      type="time"
                      value={newWinStart}
                      onChange={(e) => {
                        setNewWinStart(e.target.value);
                        if (winError) setWinError(null);
                      }}
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`busy-end-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Bitiş
                    </label>
                    <input
                      id={`busy-end-${student.ogrenciUserId}`}
                      type="time"
                      value={newWinEnd}
                      onChange={(e) => {
                        setNewWinEnd(e.target.value);
                        if (winError) setWinError(null);
                      }}
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <GlassActionButton
                      type="button"
                      variant="sky"
                      size="md"
                      onClick={() => {
                        setWinError(null);
                        if (!newWinLabel.trim()) {
                          setWinError('Lütfen aile penceresi için kısa bir açıklama yazın.');
                          return;
                        }
                        if (newWinEnd <= newWinStart) {
                          setWinError('Bitiş saati başlangıç saatinden sonra olmalıdır.');
                          return;
                        }
                        const dayVal: FamilyBusyWindow['dayOfWeek'] =
                          newWinDay === 'all' ? 'all' : Number(newWinDay);
                        const created: FamilyBusyWindow = {
                          id: `bw-${Date.now()}`,
                          dayOfWeek: dayVal,
                          startTime: newWinStart,
                          endTime: newWinEnd,
                          label: newWinLabel.trim(),
                          createdAt: new Date().toISOString(),
                        };
                        onUpdateFamilyBusyWindows([...effectiveBusyWindows, created]);
                        setNewWinLabel('');
                      }}
                    >
                      Ekle
                    </GlassActionButton>
                  </div>
                </div>
                {winError && (
                  <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                    {winError}
                  </p>
                )}
              </div>
            )}

            {effectiveBusyWindows.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Henüz tanımlı bir aile meşguliyet penceresi yok.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {effectiveBusyWindows.map((win) => {
                  const dayLabels = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
                  const dayLabel =
                    win.dayOfWeek === 'all' ? 'Her Gün' : dayLabels[win.dayOfWeek] ?? 'Gün';
                  return (
                    <div
                      key={win.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f]"
                    >
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {win.label}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {dayLabel} · {win.startTime}–{win.endTime}
                      </span>
                      {onUpdateFamilyBusyWindows && (
                        <button
                          type="button"
                          aria-label={`${win.label} penceresini sil`}
                          onClick={() =>
                            onUpdateFamilyBusyWindows(
                              effectiveBusyWindows.filter((item) => item.id !== win.id)
                            )
                          }
                          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {busyConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100"
              >
                <strong>{busyConflicts.length} bekleyen blok aile penceresiyle çakışıyor:</strong>{' '}
                {busyConflicts
                  .map(
                    (c) =>
                      `${c.dersAdi} (${formatTime24h(c.baslangicZamani)} · "${c.windowLabel}")`
                  )
                  .join(', ')}. Öğrenci kendi programında tek tıkla çakışmasız saate kaydırabilir.
              </div>
            )}
          </section>

          {/* Özellik 1: Veli İçin Tek Tıkla Onaylanabilir Önerilen Telafi Planı */}
          {recoveryProposal && (
            <section
              aria-label="Önerilen telafi planı"
              className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3 dark:border-amber-500/35 dark:bg-[#161922]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                    Önerilen Telafi Planı (AI ROI Otopilotu)
                  </p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {recoveryProposal.summaryText}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Planlanacak içerik: {recoveryProposal.konuNotu}
                  </p>
                </div>

                {onApproveRecoveryPlan && !isEditingRecovery && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={isApprovingRecovery}
                      onClick={() => setIsEditingRecovery(true)}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Düzenle
                    </GlassActionButton>
                    <GlassActionButton
                      type="button"
                      variant="emerald"
                      size="md"
                      disabled={isApprovingRecovery}
                      onClick={() => void handleApproveRecovery(false)}
                    >
                      {isApprovingRecovery ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isApprovingRecovery ? 'Onaylanıyor...' : 'Onayla'}
                    </GlassActionButton>
                  </div>
                )}
              </div>

              {isEditingRecovery && onApproveRecoveryPlan && (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:grid-cols-3 sm:items-end dark:border-[#252d3d] dark:bg-[#0d1017]">
                  <div>
                    <label
                      htmlFor={`rec-date-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Tarih
                    </label>
                    <input
                      id={`rec-date-${student.ogrenciUserId}`}
                      type="date"
                      value={recDate}
                      onChange={(e) => setRecDate(e.target.value)}
                      className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`rec-time-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Saat (24 Saat)
                    </label>
                    <TimePicker24h
                      id={`rec-time-${student.ogrenciUserId}`}
                      value={recTime}
                      onChange={setRecTime}
                      ariaLabel="Telafi başlangıç saati (24 saat)"
                      className="text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`rec-sure-${student.ogrenciUserId}`}
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Süre (dk)
                    </label>
                    <input
                      id={`rec-sure-${student.ogrenciUserId}`}
                      type="number"
                      min={15}
                      max={120}
                      value={recSureDk}
                      onChange={(e) => setRecSureDk(Number(e.target.value))}
                      className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-3 dark:border-[#1f2633]">
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={isApprovingRecovery}
                      onClick={() => {
                        setIsEditingRecovery(false);
                        setRecoveryError(null);
                      }}
                    >
                      Vazgeç
                    </GlassActionButton>
                    <GlassActionButton
                      type="button"
                      variant="emerald"
                      size="md"
                      disabled={isApprovingRecovery}
                      onClick={() => void handleApproveRecovery(true)}
                    >
                      {isApprovingRecovery && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      Güncelleyip Onayla
                    </GlassActionButton>
                  </div>
                </div>
              )}

              {recoveryError && (
                <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                  {recoveryError}
                </p>
              )}
              {recoveryNotice && (
                <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  {recoveryNotice}
                </p>
              )}
            </section>
          )}

          {/* Haftalık blok özet listesi ve durum filtresi */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Haftalık Program Durumu ({student.haftalikBloklar.length} Blok)
              </h3>
              <GlassSegmentedControl<'all' | 'completed' | 'missed' | 'pending'>
                ariaLabel="Haftalık program blok filtresi"
                roleMode="group"
                layout="wrap"
                size="sm"
                value={blockFilter}
                onChange={setBlockFilter}
                options={[
                  { id: 'all', label: `Tümü (${counts.totalBlocks})` },
                  { id: 'completed', label: `Tamamlanan (${counts.completed})` },
                  { id: 'missed', label: `Kaçırılan / Geciken (${counts.missedOrDelayed})` },
                  { id: 'pending', label: `Planlanan (${counts.pending})` },
                ]}
              />
            </div>
            {(() => {
              const filtered = student.haftalikBloklar.filter((blk) => {
                if (blockFilter === 'all') return true;
                const bucket = classifyParentBlockStatus(blk);
                if (blockFilter === 'completed') return bucket === 'completed';
                if (blockFilter === 'missed') return bucket === 'missedOrDelayed';
                return bucket === 'pending';
              });
              if (filtered.length === 0) {
                return (
                  <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                    Seçili filtrede çalışma bloğu bulunmuyor.
                  </p>
                );
              }
              return (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                  {filtered.map((blk) => {
                    const bucket = classifyParentBlockStatus(blk);
                    return (
                      <div
                        key={blk.blockId}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm dark:bg-[#07090d]"
                      >
                        <div className="space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white">{blk.dersAdi}</span>
                            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                              {TIME_FORMATTER.format(new Date(blk.baslangicZamani))}
                            </span>
                          </div>
                          <p className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                            Planlanan: {blk.sureDk} dk · Gerçekleşen:{' '}
                            {blk.gerceklesenSureDk !== null && blk.gerceklesenSureDk !== undefined
                              ? `${blk.gerceklesenSureDk} dk`
                              : '—'}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-medium ${
                            bucket === 'completed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : bucket === 'missedOrDelayed'
                              ? blk.durum === 'atlandi'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                              : 'text-sky-800 dark:text-sky-400'
                          }`}
                        >
                          {bucket === 'completed'
                            ? 'Tamamlandı'
                            : bucket === 'missedOrDelayed'
                            ? blk.durum === 'atlandi'
                              ? 'Kaçırıldı'
                              : 'Gecikti'
                            : 'Planlandı'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {section === 'contract' && onSaveGoalContract && (
        <form
          noValidate
          onSubmit={handleSaveContract}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#1f2633]">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Haftalık Hedef Sözleşmesi (Veli &amp; Öğrenci)
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                  initialContract?.ogrenciOnayi
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-700 dark:bg-[#1f2633] dark:text-slate-300'
                }`}
              >
                {initialContract?.ogrenciOnayi ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : null}
                {initialContract?.ogrenciOnayi ? 'Öğrenci Onayladı' : 'Öğrenci Onayı Bekleniyor'}
              </span>
            </div>
          </div>

          {student.toplamOdakDakika >= haftalikHedefDk && !initialContract?.odulTeslimEdildi && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200"
            >
              <span className="inline-flex items-center gap-2">
                <Award className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                <span>
                  {isContractMutuallyApproved
                    ? `Tebrikler! ${student.adSoyad} haftalık ${haftalikHedefDk} dk sözleşme hedefine (%100) ulaştı. Ödülü onaylayabilirsiniz!`
                    : `${student.adSoyad} haftalık ${haftalikHedefDk} dk hedefine ulaştı; ödül teslimi için önce sözleşmenin ortak (veli + öğrenci) onayını tamamlayın.`}
                </span>
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`contract-goal-min-${student.ogrenciUserId}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Haftalık Toplam Odak Hedefi (Dakika)
              </label>
              <input
                id={`contract-goal-min-${student.ogrenciUserId}`}
                type="number"
                min={30}
                max={3000}
                step={15}
                value={contractGoalMin}
                onChange={(e) => setContractGoalMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
              />
            </div>
            <div>
              <label
                htmlFor={`contract-goal-blocks-${student.ogrenciUserId}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Haftalık Hedeflenen Blok Sayısı
              </label>
              <input
                id={`contract-goal-blocks-${student.ogrenciUserId}`}
                type="number"
                min={1}
                max={50}
                value={contractGoalBlocks}
                onChange={(e) => setContractGoalBlocks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
              />
            </div>
          </div>

          {initialContract?.ogrenciNotu && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Öğrencinin Sözleşme Notu:
              </span>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">{initialContract.ogrenciNotu}</p>
            </div>
          )}

          <div>
            <label
              htmlFor={`contract-reward-${student.ogrenciUserId}`}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <Gift className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Haftalık Ödül / Serbest Zaman Hedefi
            </label>
            <input
              id={`contract-reward-${student.ogrenciUserId}`}
              type="text"
              value={contractRewardGoal}
              onChange={(e) => {
                setContractRewardGoal(e.target.value);
                if (contractError) setContractError(null);
              }}
              placeholder="Örn: Hafta sonu 2 saat serbest zaman / sinema"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
            />
          </div>

          <div>
            <label
              htmlFor={`contract-parent-note-${student.ogrenciUserId}`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Veli Notu / Teşvik Mesajı
            </label>
            <input
              id={`contract-parent-note-${student.ogrenciUserId}`}
              type="text"
              value={contractParentNote}
              onChange={(e) => setContractParentNote(e.target.value)}
              placeholder="Örn: Bu hafta TYT Matematik ve Paragraf bloklarını eksiksiz tamamlarsan pazar günü ödül planlayalım."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={contractParentApproved}
                onChange={(e) => setContractParentApproved(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-800 focus:ring-sky-600 dark:border-[#252d3d] dark:bg-[#07090d]"
              />
              <span>Veli olarak bu haftalık hedefleri ve şartları onaylıyorum</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {onDeliverContractReward && (
                initialContract?.odulTeslimEdildi ? (
                  <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Ödül Teslim Edildi
                  </span>
                ) : (
                  <GlassActionButton
                    type="button"
                    variant="emerald"
                    size="md"
                    disabled={
                      isDeliveringReward ||
                      !isContractMutuallyApproved ||
                      student.toplamOdakDakika < haftalikHedefDk
                    }
                    title={
                      !isContractMutuallyApproved
                        ? 'Ödül teslimi için önce sözleşmenin hem veli hem öğrenci tarafından onaylanması gerekir'
                        : student.toplamOdakDakika < haftalikHedefDk
                        ? `Öğrenci hedefi (%${haftalikTamamlanmaPct}) henüz %100'e ulaşmadı`
                        : 'Haftalık ödülü onayla ve öğrenciye bildir'
                    }
                    onClick={() => void handleDeliverRewardSafe()}
                  >
                    {isDeliveringReward ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {isDeliveringReward ? 'Onaylanıyor...' : 'Ödülü Onayla / Teslim Et'}
                  </GlassActionButton>
                )
              )}

              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                data-testid="propose-joint-goal-btn"
                disabled={isSavingContract}
                onClick={() => void saveContractInternal(true)}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Öğrenci Onayına Öner
              </GlassActionButton>

              <GlassActionButton
                type="submit"
                variant="sky"
                size="md"
                disabled={isSavingContract}
              >
                {isSavingContract ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isSavingContract ? 'Kaydediliyor...' : 'Sözleşmeyi Kaydet'}
              </GlassActionButton>
            </div>
          </div>

          {contractError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {contractError}
            </p>
          )}
          {contractNotice && (
            <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              {contractNotice}
            </p>
          )}
        </form>
      )}

      {showParentReportModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="parent-report-title"
            onClick={() => setShowParentReportModal(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
          >
            <div
              id="parent-report-card"
              onClick={(e) => e.stopPropagation()}
              className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl shadow-2xl"
            >
              <div className="h-[2px] w-full bg-sky-500 print:hidden" aria-hidden="true" />
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-[#1f2633]">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    TimeCoach AI · Veli Gelişim &amp; Güven Karnesi
                  </p>
                  <h2
                    id="parent-report-title"
                    className="mt-0.5 font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                  >
                    {parentReportData.studentName} ({parentReportData.sinifDuzeyi} · {parentReportData.hedefSinav})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Veli: {parentReportData.parentName} · {parentReportData.generatedAtLabel}
                  </p>
                </div>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  iconOnly
                  onClick={() => setShowParentReportModal(false)}
                  aria-label="Veli karnesini kapat"
                  className="print:hidden shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </GlassActionButton>
              </div>

              <div className="space-y-4 p-4 sm:space-y-5 sm:p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Haftalık Odak / Hedef</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                    {parentReportData.weeklyFocusMinutes} / {parentReportData.weeklyTargetMinutes} dk (%{parentReportData.completionPct})
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamamlanan / Geciken Blok</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {parentReportData.completedBlocks} / {parentReportData.totalBlocks} (Geciken: {parentReportData.missedOrDelayedBlocks})
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Dikkat Ritim Trendi</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-800 dark:text-sky-300">
                    {parentReportData.distractionTrendLabel} ({parentReportData.distractionWarnings} uyarı)
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 text-xs space-y-1.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-slate-800 dark:text-slate-200">
                  <strong>Ortak Hedef Sözleşmesi:</strong> {parentReportData.contractSummaryLabel}
                </p>
                {parentReportData.latestExamLabel && (
                  <p className="text-slate-700 dark:text-slate-300">
                    <strong>Son Deneme:</strong> {parentReportData.latestExamLabel}
                  </p>
                )}
                {parentReportData.curriculumPct !== null && (
                  <p className="text-slate-700 dark:text-slate-300">
                    <strong>Müfredat İlerlemesi:</strong> %{parentReportData.curriculumPct}
                  </p>
                )}
                {parentReportData.mistakeSummaryLabel && (
                  <p className="text-slate-700 dark:text-slate-300">
                    <strong>Yanlış Kutusu Eğilimi:</strong> {parentReportData.mistakeSummaryLabel}
                  </p>
                )}
                <p className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Mahremiyet koruması: Öğrencinin AI Koç sohbetleri ve bireysel soru notları bu rapora dahil edilmez.
                </p>
              </div>

              {parentReportData.recentBlocks.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1f2633]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 dark:bg-[#07090d] dark:text-slate-300">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Ders</th>
                        <th className="px-3.5 py-2.5 font-semibold">Tarih / Saat</th>
                        <th className="px-3.5 py-2.5 font-semibold">Süre</th>
                        <th className="px-3.5 py-2.5 font-semibold">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#1f2633]">
                      {parentReportData.recentBlocks.map((blk) => (
                        <tr key={blk.blockId} className="bg-white dark:bg-[#11161f]">
                          <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                            {blk.dersAdi}
                          </td>
                          <td className="px-3.5 py-2 font-mono-tabular text-slate-600 dark:text-slate-300">
                            {blk.dateLabel}
                          </td>
                          <td className="px-3.5 py-2 font-mono-tabular text-slate-600 dark:text-slate-300">
                            {blk.sureDk} dk
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-sky-800 dark:text-sky-300">
                            {blk.durumLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-[#1f2633] print:hidden">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleDownloadWeeklyReport}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  HTML İndir
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handlePrintParentReport}
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  PDF Olarak Yazdır / Kaydet
                </GlassActionButton>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}
    </section>
  );
}
