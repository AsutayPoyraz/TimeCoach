// src/components/TeacherDashboardView.tsx
// Öğretmen rolü ana ekranı: Anonimleştirilmiş toplu pilot istatistikleri ve
// D4 Sınıf / Dershane Grupları + Ödev Değerlendirme yönetimi.

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookCheck,
  CalendarPlus,
  Download,
  FileText,
  Filter,
  Loader2,
  MessageSquare,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type {
  AssignmentAiReviewResult,
  ClassAssignmentSubmission,
  ClassGroupSummary,
  InteractiveQuizAttempt,
  ParentTeacherMessage,
  StructuredQuizPayload,
  TeacherMicroIntervention,
  TeacherPilotStats,
  TeacherStudentDetail,
  UserProfile,
} from '../types/timecoach';
import {
  buildWeeklyProgressReportHtml,
  toYmdLocal,
} from '../utils/academicFeatures';
import { computeGroupFilteredTeacherStats } from '../utils/phase3Features';
import { buildMicroInterventionAssignmentDraft } from '../utils/smartFeatures';
import { buildTeacherEarlyWarningRadar } from '../utils/coachingInsights';
import {
  computeTeacherPrintableReport,
  formatTeacherGoalProposalMessageBody,
} from '../utils/jointGoalReport';
import { formatDateTime24h } from '../utils/timeFormat';
import { ClassGroupsView } from './ClassGroupsView';
import { ClassMasteryHeatmap, type RemedialOpenTarget } from './ClassMasteryHeatmap';
import { CrossSubjectExamClashRadar } from './FamilyAndTeacherExtras';
import { TeamFocusMarathonCard } from './AdvancedSuiteTools';
import {
  BatchParentMeetingCard,
  ConfidencePollCard,
} from './ParentTeacherExpansionTools';
import {
  AssignmentRubricBuilderCard,
  BalancedStudyGroupsCard,
  CoachingPrescriptionCard,
} from './ParentTeacherExpansionNextTools';
import { ExitTicketModal } from './ExitTicketModal';
import { KvkkRightsPanel } from './KvkkRightsPanel';
import { RemedialPackageBuilderModal } from './RemedialPackageBuilderModal';
import {
  ParentMeetingOnePagerButton,
  printParentMeetingOnePager,
} from './QualityEnhancements';
import {
  IndividualStudentMeetingCardSection,
  RecurringHomeworkTemplateCard,
  TeacherClassPulsePanel,
} from './ParentTeacherPack11Tools';
import {
  UiDensityPreferenceCard,
  WeeklyDigestNewsletterCard,
} from './SharedPack11Tools';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';
import { CollapsibleToolCard } from './CollapsibleToolCard';
import { type TeacherClassesTab } from '../utils/uiSimplify';
import { loadTeacherTemplates, type TeacherTemplateItem } from '../utils/teacherTemplates';
import { computeWorkloadCalibration } from '../utils/roleEnhancements';
import {
  ClassAttendancePanel,
  ClassComparisonCard,
  ExamBlueprintPanel,
  TeacherAppointmentsCard,
  TeacherStudentNotesCard,
} from './TeacherPowerTools';
import {
  ClassCommonTrapsAgendaCard,
  DailyHomeworkQuotaCard,
} from './TeacherPack8Tools';
import { TeacherClassSprintCard } from './RoleWowTools';
import { DataHygieneAndBackupCard } from './DataHygieneBackupCard';

export type TeacherDashboardSection =
  | 'classes'
  | 'assignments'
  | 'announcements'
  | 'analytics'
  | 'intervention'
  | 'messages'
  | 'profile';

interface TeacherDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  activeSection?: TeacherDashboardSection;
  isBusy: boolean;
  stats: TeacherPilotStats | null;
  microInterventions?: TeacherMicroIntervention[];
  classGroups: ClassGroupSummary[];
  parentTeacherMessages?: ParentTeacherMessage[];
  onSelectPilotGroupFilter?: (grupId?: number | 'all') => Promise<void>;
  onFetchStudentDetail?: (ogrenciUserId: number) => Promise<TeacherStudentDetail | null>;
  onAssignStudyBlocks?: (params: {
    grupId: number;
    targetStudentUserId?: number | null;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }) => Promise<number>;
  onSendParentTeacherMessage?: (params: {
    ogrenciUserId?: number | null;
    ogrenciAdSoyad?: string | null;
    baslik?: string | null;
    icerik: string;
  }) => Promise<void>;
  onCreateGroup: (grupAdi: string) => Promise<void>;
  onUpdateGroup?: (grupId: number, grupAdi: string) => Promise<void>;
  onDeleteGroup?: (grupId: number) => Promise<void>;
  onRemoveStudentFromGroup?: (grupId: number, ogrenciUserId: number) => Promise<void>;
  onJoinGroup: (davetKodu: string) => Promise<void>;
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    dosyaUrl?: string | null;
    dosyaAdi?: string | null;
    sonTarih?: string | null;
    structuredQuiz?: StructuredQuizPayload | null;
  }) => Promise<void>;
  onUpdateAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string;
    sonTarih?: string | null;
  }) => Promise<void>;
  onDeleteAssignment?: (odevId: number) => Promise<void>;
  onSubmitAssignment: (params: {
    odevId: number;
    cevapMetni?: string;
    cevapDosyaUrl?: string | null;
    cevapDosyaAdi?: string | null;
    quizAttempt?: InteractiveQuizAttempt | null;
  }) => Promise<void>;
  onGradeSubmission: (
    cevapId: number,
    notPuan: string,
    ogretmenGeriBildirimi: string
  ) => Promise<void>;
  onCreateAnnouncement?: (params: {
    grupId: number;
    baslik: string;
    icerik: string;
    oncelik: 'normal' | 'sinav_hatirlatma';
  }) => Promise<void>;
  onDeleteAnnouncement?: (grupId: number, duyuruId: number) => Promise<void>;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  hasActiveAiProvider?: boolean;
  onAnalyzeAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    submissions: ClassAssignmentSubmission[];
    useAi?: boolean;
  }) => Promise<AssignmentAiReviewResult>;
  initialMessageDraft?: {
    studentId: number;
    title: string;
    body: string;
  } | null;
  onPrepareParentMessage?: (draft: {
    studentId: number;
    title: string;
    body: string;
  }) => void;
  onClearMessageDraft?: () => void;
  onProposeJointGoal?: (input: {
    ogrenciUserId: number;
    ogrenciAdSoyad?: string | null;
    haftalikOdakHedefDk: number;
    haftalikBlokHedef: number;
    odulHedefi?: string | null;
    note: string;
  }) => Promise<void>;
  teacherTemplates?: TeacherTemplateItem[];
  onSaveTeacherTemplate?: (
    input: Omit<TeacherTemplateItem, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<TeacherTemplateItem[]>;
  onDeleteTeacherTemplate?: (templateId: string) => Promise<void>;
  onShareTeacherTemplate?: (
    template: TeacherTemplateItem
  ) => Promise<{ shareCode: string; templates: TeacherTemplateItem[] }>;
  onImportTeacherTemplateByCode?: (
    code: string
  ) => Promise<
    | { ok: true; imported: TeacherTemplateItem; templates: TeacherTemplateItem[] }
    | { ok: false; error: string }
  >;
}

export function TeacherDashboardView({
  profile,
  authMode,
  activeSection = 'classes',
  isBusy,
  stats,
  microInterventions = [],
  classGroups,
  parentTeacherMessages = [],
  onSelectPilotGroupFilter,
  onFetchStudentDetail,
  onAssignStudyBlocks,
  onSendParentTeacherMessage,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onRemoveStudentFromGroup,
  onJoinGroup,
  onCreateAssignment,
  onUpdateAssignment,
  onDeleteAssignment,
  onSubmitAssignment,
  onGradeSubmission,
  onCreateAnnouncement,
  onDeleteAnnouncement,
  onExportData,
  onDeleteAccount,
  hasActiveAiProvider = false,
  onAnalyzeAssignment,
  initialMessageDraft = null,
  onPrepareParentMessage,
  onClearMessageDraft,
  onProposeJointGoal,
  teacherTemplates,
  onSaveTeacherTemplate,
  onDeleteTeacherTemplate,
  onShareTeacherTemplate,
  onImportTeacherTemplateByCode,
}: TeacherDashboardViewProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<number | 'all'>('all');
  const [classesTab, setClassesTab] = useState<TeacherClassesTab>('roster');
  const [msgTargetStudentId, setMsgTargetStudentId] = useState<string>(
    () => (initialMessageDraft ? String(initialMessageDraft.studentId) : '')
  );
  const [msgTitle, setMsgTitle] = useState(() => initialMessageDraft?.title ?? '');
  const [msgBody, setMsgBody] = useState(() => initialMessageDraft?.body ?? '');
  const [msgError, setMsgError] = useState<string | null>(null);
  const [msgSuccess, setMsgSuccess] = useState<string | null>(null);
  const [isSendingMsg, setIsSendingMsg] = useState(false);
  const [assigningInterventionId, setAssigningInterventionId] = useState<string | null>(null);
  const [assigningTestInterventionId, setAssigningTestInterventionId] = useState<string | null>(null);
  const [interventionNotice, setInterventionNotice] = useState<string | null>(null);
  const [interventionError, setInterventionError] = useState<string | null>(null);
  const [remedialTarget, setRemedialTarget] = useState<RemedialOpenTarget | null>(null);
  const [remedialDefaultGroupId, setRemedialDefaultGroupId] = useState<number | undefined>(undefined);
  const [exitTicketTarget, setExitTicketTarget] = useState<RemedialOpenTarget | null>(null);
  const [exitTicketDefaultGroupId, setExitTicketDefaultGroupId] = useState<number | undefined>(undefined);
  const [assigningInterventionRecipeId, setAssigningInterventionRecipeId] = useState<string | null>(null);
  const [showTeacherReportModal, setShowTeacherReportModal] = useState(false);
  const [showGoalProposalModal, setShowGoalProposalModal] = useState(false);
  const [proposalStudentId, setProposalStudentId] = useState<string>('');
  const [proposalGoalMinutes, setProposalGoalMinutes] = useState<number>(900);
  const [proposalGoalBlocks, setProposalGoalBlocks] = useState<number>(14);
  const [proposalReward, setProposalReward] = useState<string>('Hafta sonu 2 saat serbest zaman');
  const [proposalNote, setProposalNote] = useState<string>('');
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [analyticsNotice, setAnalyticsNotice] = useState<string | null>(null);
  const [studentDetailsById, setStudentDetailsById] = useState<Record<number, TeacherStudentDetail | undefined>>({});
  const fetchedStudentIdsRef = useRef<Set<number>>(new Set());
  const msgLockRef = useRef(false);
  const interventionLockRef = useRef(false);

  useEffect(() => {
    if (!initialMessageDraft) return;
    setMsgTargetStudentId(String(initialMessageDraft.studentId));
    setMsgTitle(initialMessageDraft.title);
    setMsgBody(initialMessageDraft.body);
    setMsgError(null);
    setMsgSuccess(null);
  }, [initialMessageDraft]);

  const uniqueStudents = useMemo(() => {
    const map = new Map<number, { userId: number; adSoyad: string }>();
    for (const grp of classGroups) {
      for (const m of grp.uyeler ?? []) {
        if (!map.has(m.userId)) {
          map.set(m.userId, { userId: m.userId, adSoyad: m.adSoyad });
        }
      }
    }
    return Array.from(map.values());
  }, [classGroups]);

  useEffect(() => {
    if (uniqueStudents.length === 0) return;
    if (
      msgTargetStudentId &&
      !uniqueStudents.some((s) => String(s.userId) === msgTargetStudentId)
    ) {
      setMsgTargetStudentId(String(uniqueStudents[0].userId));
    }
  }, [uniqueStudents, msgTargetStudentId]);

  useEffect(() => {
    if (activeSection !== 'intervention' || !onFetchStudentDetail || uniqueStudents.length === 0) {
      return;
    }
    const missing = uniqueStudents
      .filter((s) => !fetchedStudentIdsRef.current.has(s.userId))
      .slice(0, 20);
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((s) => fetchedStudentIdsRef.current.add(s.userId));

    void Promise.allSettled(
      missing.map(async (s) => {
        const detail = await onFetchStudentDetail(s.userId);
        return { userId: s.userId, detail };
      })
    ).then((results) => {
      if (cancelled) return;
      setStudentDetailsById((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value.detail) {
            next[r.value.userId] = r.value.detail;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeSection, onFetchStudentDetail, uniqueStudents]);

  const handleSendMessageToParent = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSendParentTeacherMessage || msgLockRef.current || isSendingMsg) return;
    setMsgError(null);
    setMsgSuccess(null);
    const trimmed = msgBody.trim();
    if (trimmed.length < 3) {
      setMsgError('Lütfen veliye iletilecek en az 3 karakterlik bir mesaj yazın.');
      return;
    }
    const targetId = msgTargetStudentId ? Number(msgTargetStudentId) : uniqueStudents[0]?.userId ?? null;
    const targetStudent = uniqueStudents.find((s) => s.userId === targetId) ?? null;
    msgLockRef.current = true;
    setIsSendingMsg(true);
    try {
      await onSendParentTeacherMessage({
        ogrenciUserId: targetStudent?.userId ?? null,
        ogrenciAdSoyad: targetStudent?.adSoyad ?? null,
        baslik: msgTitle.trim() || null,
        icerik: trimmed,
      });
      setMsgTitle('');
      setMsgBody('');
      onClearMessageDraft?.();
      setMsgSuccess('Bilgilendirme mesajı veli bildirim kutusuna iletildi.');
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      msgLockRef.current = false;
      setIsSendingMsg(false);
    }
  };

  useEffect(() => {
    if (
      selectedGroupId !== 'all' &&
      !classGroups.some((g) => g.grupId === selectedGroupId)
    ) {
      setSelectedGroupId('all');
      void onSelectPilotGroupFilter?.('all');
    }
  }, [classGroups, onSelectPilotGroupFilter, selectedGroupId]);

  const filteredStats = useMemo(
    () =>
      computeGroupFilteredTeacherStats({
        overallStats: stats,
        selectedGroupId,
        groups: classGroups,
        perGroupStatsMap: stats?.sinifBazliIstatistikler,
      }),
    [stats, selectedGroupId, classGroups]
  );

  const reconciledStats = useMemo(() => {
    if (!filteredStats) return null;
    const totalFromSubjects = filteredStats.dersDagilimi.reduce(
      (acc, row) => acc + row.tamamlananSayisi,
      0
    );
    const totalSessions =
      filteredStats.dersDagilimi.length > 0
        ? totalFromSubjects
        : filteredStats.toplamTamamlananOturum;
    return {
      ...filteredStats,
      toplamTamamlananOturum: totalSessions,
    };
  }, [filteredStats]);

  const selectedGroupName = useMemo(() => {
    if (selectedGroupId === 'all') return 'Tüm Sınıflar (Pilot Geneli)';
    return classGroups.find((g) => g.grupId === selectedGroupId)?.grupAdi ?? 'Seçili Sınıf';
  }, [classGroups, selectedGroupId]);

  const handleGroupFilterChange = (nextValue: string) => {
    const nextId: number | 'all' = nextValue === 'all' ? 'all' : Number(nextValue);
    setSelectedGroupId(nextId);
    void onSelectPilotGroupFilter?.(nextId);
  };

  const visibleInterventions = useMemo(() => {
    if (selectedGroupId === 'all') return microInterventions;
    return microInterventions.filter((item) => item.grupId === selectedGroupId);
  }, [microInterventions, selectedGroupId]);

  const earlyWarningRadar = useMemo(
    () =>
      buildTeacherEarlyWarningRadar({
        groups: classGroups,
        selectedGroupId,
      }),
    [classGroups, selectedGroupId]
  );

  const handleAssignMicroIntervention = async (item: TeacherMicroIntervention) => {
    if (!onAssignStudyBlocks || interventionLockRef.current || assigningInterventionId) return;
    setInterventionError(null);
    setInterventionNotice(null);
    interventionLockRef.current = true;
    setAssigningInterventionId(item.id);
    try {
      const target = new Date();
      target.setDate(target.getDate() + 1);
      target.setHours(18, 0, 0, 0);
      const count = await onAssignStudyBlocks({
        grupId: item.grupId,
        dersAdi: item.dersAdi,
        konuNotu: item.suggestedTitle || `Mikro Müdahale Telafisi: ${item.konu}`,
        baslangicZamani: target.toISOString(),
        sureDk: item.recommendedDurationDk,
        molaDk: 10,
      });
      setInterventionNotice(
        `"${item.konu}" için ${item.grupAdi} grubuna (${count} öğrenci) ${item.recommendedDurationDk} dk telafi bloğu atandı.`
      );
    } catch (err) {
      setInterventionError(
        err instanceof Error ? err.message : 'Mikro müdahale bloğu atanamadı.'
      );
    } finally {
      interventionLockRef.current = false;
      setAssigningInterventionId(null);
    }
  };

  const handleAssignMicroTest = async (item: TeacherMicroIntervention) => {
    if (interventionLockRef.current || assigningTestInterventionId) return;
    setInterventionError(null);
    setInterventionNotice(null);
    interventionLockRef.current = true;
    setAssigningTestInterventionId(item.id);
    try {
      const draft = buildMicroInterventionAssignmentDraft(item);
      await onCreateAssignment(draft);
      setInterventionNotice(
        `"${draft.baslik}" telafi ödevi/testi ${item.grupAdi} grubuna (${item.studentCount} öncelikli öğrenci) tek tıkla atandı.`
      );
    } catch (err) {
      setInterventionError(
        err instanceof Error ? err.message : 'Telafi testi/ödevi atanamadı.'
      );
    } finally {
      interventionLockRef.current = false;
      setAssigningTestInterventionId(null);
    }
  };

  const handleAssignInterventionRecipe = async (tpl: TeacherTemplateItem) => {
    if (
      !onAssignStudyBlocks ||
      interventionLockRef.current ||
      assigningInterventionRecipeId ||
      !tpl.recipeBlocks ||
      tpl.recipeBlocks.length === 0
    ) {
      return;
    }
    const targetGroup =
      selectedGroupId === 'all'
        ? classGroups[0]
        : classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0];
    if (!targetGroup) {
      setInterventionError('Reçete atamak için önce en az bir sınıf grubu oluşturun.');
      return;
    }
    setInterventionError(null);
    setInterventionNotice(null);
    interventionLockRef.current = true;
    setAssigningInterventionRecipeId(tpl.id);
    try {
      const now = new Date();
      const first = tpl.recipeBlocks[0];
      const [firstHour, firstMin] = first.time.split(':').map((n) => Number(n) || 0);
      const firstCandidate = new Date(now);
      firstCandidate.setDate(firstCandidate.getDate() + Math.max(0, first.dayOffset));
      firstCandidate.setHours(firstHour, firstMin, 0, 0);
      const shiftDays = firstCandidate.getTime() <= now.getTime() ? 1 : 0;

      let assignedCount = 0;
      for (const blk of tpl.recipeBlocks) {
        const [hh, mm] = blk.time.split(':').map((n) => Number(n) || 0);
        const start = new Date(now);
        start.setDate(start.getDate() + Math.max(0, blk.dayOffset) + shiftDays);
        start.setHours(hh, mm, 0, 0);
        assignedCount += await onAssignStudyBlocks({
          grupId: targetGroup.grupId,
          dersAdi: blk.dersAdi,
          konuNotu: blk.konuNotu,
          baslangicZamani: start.toISOString(),
          sureDk: blk.sureDk,
          molaDk: 10,
        });
      }
      setInterventionNotice(
        `"${tpl.name}" 3 günlük reçetesi ${targetGroup.grupAdi} sınıfına (${tpl.recipeBlocks.length} blok · toplam ${assignedCount} atama) tanımlandı.`
      );
    } catch (err) {
      setInterventionError(
        err instanceof Error ? err.message : '3 günlük çalışma reçetesi atanamadı.'
      );
    } finally {
      interventionLockRef.current = false;
      setAssigningInterventionRecipeId(null);
    }
  };

  const handleDownloadClassReport = () => {
    const html = buildWeeklyProgressReportHtml({
      title: 'TimeCoach AI · Sınıf & Pilot Haftalık Raporu',
      subtitle: `${profile.adSoyad} · ${selectedGroupName} · ${classGroups.length} Sınıf Grubu`,
      teacherStats: reconciledStats,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-sinif-raporu-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const teacherPrintableReport = useMemo(
    () =>
      computeTeacherPrintableReport({
        teacherName: profile.adSoyad,
        groupName: selectedGroupName,
        stats: reconciledStats,
        earlyWarningItems: earlyWarningRadar.items,
        totalStudentsInGroups: uniqueStudents.length,
      }),
    [earlyWarningRadar.items, profile.adSoyad, reconciledStats, selectedGroupName, uniqueStudents.length]
  );

  const handlePrintTeacherReport = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.body.classList.add('tc-printing-teacher-report');
    const cleanup = () => {
      document.body.classList.remove('tc-printing-teacher-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const handleSubmitGoalProposal = async (e: FormEvent) => {
    e.preventDefault();
    if (proposalBusy) return;
    setProposalError(null);
    const targetId = Number(proposalStudentId || uniqueStudents[0]?.userId);
    const targetStudent = uniqueStudents.find((s) => s.userId === targetId) ?? uniqueStudents[0] ?? null;
    if (!targetStudent) {
      setProposalError('Ortak hedef önerebilmek için sınıf grubunda en az bir öğrenci olmalıdır.');
      return;
    }
    if (!Number.isFinite(proposalGoalMinutes) || proposalGoalMinutes < 60 || proposalGoalMinutes > 3000) {
      setProposalError('Haftalık odak hedefi 60 ile 3000 dakika arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(proposalGoalBlocks) || proposalGoalBlocks < 1 || proposalGoalBlocks > 50) {
      setProposalError('Haftalık blok hedefi 1 ile 50 arasında olmalıdır.');
      return;
    }
    setProposalBusy(true);
    try {
      const noteText =
        proposalNote.trim() ||
        `${targetStudent.adSoyad} için bu hafta ${Math.round(proposalGoalMinutes)} dk odak (${Math.round(proposalGoalBlocks)} blok) hedefini öneriyorum.`;
      if (onProposeJointGoal) {
        await onProposeJointGoal({
          ogrenciUserId: targetStudent.userId,
          ogrenciAdSoyad: targetStudent.adSoyad,
          haftalikOdakHedefDk: Math.round(proposalGoalMinutes),
          haftalikBlokHedef: Math.round(proposalGoalBlocks),
          odulHedefi: proposalReward.trim() || null,
          note: noteText,
        });
      } else if (onSendParentTeacherMessage) {
        await onSendParentTeacherMessage({
          ogrenciUserId: targetStudent.userId,
          ogrenciAdSoyad: targetStudent.adSoyad,
          baslik: 'Ortak Hedef Önerisi',
          icerik: formatTeacherGoalProposalMessageBody({
            haftalikOdakHedefDk: Math.round(proposalGoalMinutes),
            haftalikBlokHedef: Math.round(proposalGoalBlocks),
            odulHedefi: proposalReward.trim() || null,
            note: noteText,
          }),
        });
      }
      setShowGoalProposalModal(false);
      setProposalNote('');
      setAnalyticsNotice(
        `${targetStudent.adSoyad} için ${Math.round(proposalGoalMinutes)} dk (${Math.round(proposalGoalBlocks)} blok) ortak hedef önerisi öğrenci ve veliye iletildi.`
      );
    } catch (err) {
      setProposalError(err instanceof Error ? err.message : 'Ortak hedef önerisi gönderilemedi.');
    } finally {
      setProposalBusy(false);
    }
  };

  const sectionTitle =
    activeSection === 'assignments'
      ? 'Ödevler & Değerlendirme'
      : activeSection === 'announcements'
      ? 'Sınıf Duyuruları & Blok Ata'
      : activeSection === 'analytics'
      ? 'Analiz & Raporlar'
      : activeSection === 'intervention'
      ? 'Müdahale & Konu Hakimiyeti'
      : activeSection === 'messages'
      ? 'Veli Mesajlaşma & Bildirim Kutusu'
      : activeSection === 'profile'
      ? 'Profilim & KVKK Veri Yönetimi'
      : 'Sınıflar & Öğrenciler';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-400">
            {profile.adSoyad} · Öğretmen Paneli
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {sectionTitle}
          </h1>
        </div>

        {(activeSection === 'analytics' || activeSection === 'intervention') && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 dark:border-[#252d3d] dark:bg-[#11161f] min-h-[40px]">
              <Filter className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
              <label htmlFor="teacher-pilot-group-filter" className="sr-only">
                Pilot metrik sınıf filtresi
              </label>
              <select
                id="teacher-pilot-group-filter"
                aria-label="Pilot metrik sınıf filtresi"
                value={selectedGroupId === 'all' ? 'all' : String(selectedGroupId)}
                onChange={(e) => handleGroupFilterChange(e.target.value)}
                className="bg-transparent pr-2 text-xs font-semibold text-slate-800 focus:outline-none dark:text-slate-100 min-h-[32px]"
              >
                <option value="all" className="bg-white text-slate-900 dark:bg-[#11161f] dark:text-slate-100">
                  Tüm Sınıflar (Pilot Geneli)
                </option>
                {classGroups.map((g) => (
                  <option
                    key={g.grupId}
                    value={String(g.grupId)}
                    className="bg-white text-slate-900 dark:bg-[#11161f] dark:text-slate-100"
                  >
                    {g.grupAdi}
                  </option>
                ))}
              </select>
            </div>

            {activeSection === 'analytics' && (
              <>
                {(onProposeJointGoal || onSendParentTeacherMessage) && uniqueStudents.length > 0 && (
                  <GlassActionButton
                    type="button"
                    variant="sky"
                    size="md"
                    data-testid="teacher-propose-goal-btn"
                    onClick={() => {
                      setProposalStudentId(String(uniqueStudents[0].userId));
                      setProposalError(null);
                      setShowGoalProposalModal(true);
                    }}
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    Ortak Hedef Öner
                  </GlassActionButton>
                )}
                {uniqueStudents.length > 0 && (
                  <ParentMeetingOnePagerButton
                    onClick={() => {
                      const targetStudent = uniqueStudents[0];
                      const activeClass =
                        classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0];
                      const avgMin = reconciledStats?.ortalamaHaftalikOdakDk ?? 0;
                      const compRate = reconciledStats?.ortalamaTamamlanmaOrani ?? 0;
                      const completedCount = (reconciledStats?.dersDagilimi ?? []).reduce(
                        (sum, d) => sum + (d.tamamlananSayisi ?? 0),
                        0
                      );
                      const totalCount = (reconciledStats?.dersDagilimi ?? []).reduce(
                        (sum, d) => sum + (d.blokSayisi ?? 0),
                        0
                      );
                      const missedCount = Math.max(0, totalCount - completedCount);
                      printParentMeetingOnePager({
                        studentName: activeClass?.grupAdi ? `${activeClass.grupAdi} Sınıf Özeti` : targetStudent.adSoyad,
                        className: activeClass?.grupAdi ?? 'Sınıf',
                        periodLabel: 'Son 4 Haftalık Sınıf Ortalaması',
                        weeklyAvgMinutes: avgMin,
                        completionRatePct: compRate,
                        completedBlocks: completedCount,
                        totalBlocks: totalCount,
                        missedBlocks: missedCount,
                        examTrendLabel:
                          compRate >= 70
                            ? 'Sınıfın genel çalışma ritmi istikrarlı biçimde ilerliyor.'
                            : 'Düzenli kısa tekrar bloklarıyla sınıf ivmesi artırılabilir.',
                        strengths: [
                          compRate >= 60 ? 'Sınıf içi çalışma planına uyum' : 'Düzenli yoklama ve katılım',
                          'Tekrar ve geri bildirimlere açıklık',
                        ],
                        growthAreas: [
                          missedCount > 2
                            ? 'Haftalık blokların günlere daha dengeli dağıtılması'
                            : 'Zorlanılan dersler için kısa deneme analizleri',
                        ],
                      });
                    }}
                  />
                )}
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleDownloadClassReport}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  HTML İndir
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  data-testid="open-teacher-report-btn"
                  onClick={() => setShowTeacherReportModal(true)}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Gelişim Karnesi (PDF)
                </GlassActionButton>
              </>
            )}
          </div>
        )}
      </div>

      {analyticsNotice && activeSection === 'analytics' && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200"
        >
          <span>{analyticsNotice}</span>
          <button
            type="button"
            onClick={() => setAnalyticsNotice(null)}
            className="rounded px-2 py-0.5 text-[11px] hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
          >
            Kapat
          </button>
        </div>
      )}

      {activeSection === 'analytics' && (
        <div className="space-y-6">
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Öğrenci gizliliği kapsamında genel pilot metrikleri anonim olarak sunulur; bireysel ödev yanıtları ise yalnızca kendi davet kodunuzla katılan sınıf grubunuz içinde görünür. Şu an görüntülenen kapsam:{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">{selectedGroupName}</strong>.
            </span>
          </div>

          {reconciledStats && (
        <>
          <section
            aria-label="Anonim pilot metrikleri"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-4"
          >
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pilot Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.toplamOgrenci}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan Oturum</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.toplamTamamlananOturum}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Tamamlanma</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                %{reconciledStats.ortalamaTamamlanmaOrani}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Odak / Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.ortalamaHaftalikOdakDk} dk
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Ders Bazlı Program Tamamlanma Dağılımı
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                Ort. dikkat uyarısı: {reconciledStats.ortalamaDikkatUyarisi} / öğrenci
              </span>
            </div>

            {reconciledStats.dersDagilimi.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Henüz ders bloğu verisi oluşmamış.</p>
            ) : (
              <div className="space-y-3">
                {reconciledStats.dersDagilimi.map((row) => {
                  const pct =
                    row.blokSayisi > 0
                      ? Math.round((row.tamamlananSayisi / row.blokSayisi) * 100)
                      : 0;
                  return (
                    <div key={row.dersAdi} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{row.dersAdi}</span>
                        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                          {row.tamamlananSayisi} / {row.blokSayisi} oturum (%{pct})
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
          )}

          {/* Öğrenci Erken Uyarı & Katılım Radarı */}
          <section
            aria-label="Öğrenci erken uyarı ve katılım radarı"
            data-testid="teacher-early-warning-radar"
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Öğrenci Erken Uyarı &amp; Katılım Radarı
                </h2>
              </div>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                {earlyWarningRadar.evaluatedStudentCount} öğrenci tarandı · {earlyWarningRadar.items.length} destek öncelikli
              </span>
            </div>

            {earlyWarningRadar.items.length === 0 ? (
              <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                Seçili sınıf kapsamında gecikmiş veya eksik ödevi bulunan öğrenci tespit edilmedi.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                {earlyWarningRadar.items.map((item) => (
                  <div
                    key={`radar-${item.grupId}-${item.studentId}`}
                    className="flex flex-col gap-3 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between dark:bg-[#07090d]"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.adSoyad}
                        </strong>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{item.grupAdi}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span
                          className={`font-semibold ${
                            item.riskLevel === 'yuksek'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {item.riskLevel === 'yuksek' ? 'Yüksek Öncelik' : 'Orta Öncelik'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        {item.reasons.join(' · ')}
                      </p>
                    </div>

                    {onPrepareParentMessage && (
                      <GlassActionButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onPrepareParentMessage({
                            studentId: item.studentId,
                            title: item.suggestedParentMessageTitle,
                            body: item.suggestedParentMessageBody,
                          })
                        }
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        Veliye Bilgilendirme Hazırla
                      </GlassActionButton>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <ClassComparisonCard
            classGroups={classGroups}
            studentDetailsById={studentDetailsById}
            stats={stats}
          />
          <BatchParentMeetingCard
            classGroups={classGroups}
            studentDetailsById={studentDetailsById}
          />
          <IndividualStudentMeetingCardSection
            students={uniqueStudents}
            classGroups={classGroups}
            studentDetailsById={studentDetailsById}
            onFetchStudentDetail={onFetchStudentDetail}
          />
          <WeeklyDigestNewsletterCard
            userKey={profile.uid}
            role="ogretmen"
            displayName={profile.adSoyad}
            completedMinutes={reconciledStats?.ortalamaHaftalikOdakDk ?? 0}
            completedBlocks={(reconciledStats?.dersDagilimi ?? []).reduce(
              (sum, d) => sum + (d.tamamlananSayisi ?? 0),
              0
            )}
            totalBlocks={(reconciledStats?.dersDagilimi ?? []).reduce(
              (sum, d) => sum + (d.blokSayisi ?? 0),
              0
            )}
          />
          <ConfidencePollCard teacherUid={profile.uid} />
          <ExamBlueprintPanel teacherUid={profile.uid} />
        </div>
      )}

      {activeSection === 'intervention' && (
        <div className="space-y-6">
          <ClassMasteryHeatmap
            students={uniqueStudents}
            classGroups={classGroups}
            studentDetailsById={studentDetailsById}
            onOpenRemedialBuilder={(target) => {
              setRemedialDefaultGroupId(selectedGroupId === 'all' ? undefined : selectedGroupId);
              setRemedialTarget(target);
            }}
            onOpenExitTicket={(target) => {
              setExitTicketDefaultGroupId(selectedGroupId === 'all' ? undefined : selectedGroupId);
              setExitTicketTarget(target);
            }}
          />

          {onAssignStudyBlocks &&
            (() => {
              const allTemplates = teacherTemplates ?? loadTeacherTemplates();
              const recipeTemplates = allTemplates.filter(
                (t) => t.kind === 'study_recipe' && t.recipeBlocks && t.recipeBlocks.length > 0
              );
              if (recipeTemplates.length === 0) return null;
              const targetGroup =
                selectedGroupId === 'all'
                  ? classGroups[0]
                  : classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0];
              return (
                <section
                  aria-label="3 günlük çalışma reçeteleri"
                  className="tc-glass-panel rounded-2xl p-6 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        3 Günlük Hazır Çalışma Reçeteleri
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {targetGroup
                          ? `Tek tıkla ${targetGroup.grupAdi} sınıfına 3 günlük ardışık çalışma bloğu serisi atar ve iş yükü kalibrasyonunu gösterir.`
                          : 'Reçete atamak için önce bir sınıf grubu oluşturun.'}
                      </p>
                    </div>
                  </div>
                  {interventionError && (
                    <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                      {interventionError}
                    </p>
                  )}
                  {interventionNotice && (
                    <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      {interventionNotice}
                    </p>
                  )}
                  <div className="grid gap-3 md:grid-cols-3">
                    {recipeTemplates.map((tpl) => {
                      const totalMin = (tpl.recipeBlocks ?? []).reduce(
                        (acc, b) => acc + b.sureDk,
                        0
                      );
                      const calib = computeWorkloadCalibration({
                        avgPilotWeeklyFocusDk: reconciledStats?.ortalamaHaftalikOdakDk,
                        avgCompletionRate: reconciledStats?.ortalamaTamamlanmaOrani,
                        proposedDurationDk: totalMin,
                      });
                      const isRunning = assigningInterventionRecipeId === tpl.id;
                      return (
                        <article
                          key={tpl.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-[#252d3d] dark:bg-[#0d1017]"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                                {tpl.name}
                              </h3>
                              <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                                {totalMin} dk
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300">{tpl.description}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Kalibrasyon: %{calib.utilizationPct} kapasite (
                              {calib.level === 'uygun'
                                ? 'Uygun'
                                : calib.level === 'sinirda'
                                ? 'Sınırda'
                                : 'Yoğun'}
                              )
                              {tpl.shareCode ? ` · Zümre: ${tpl.shareCode}` : ''}
                              {tpl.syncedToCloud ? ' · Bulut Senkronlu' : ''}
                            </p>
                          </div>
                          <GlassActionButton
                            type="button"
                            variant="sky"
                            size="sm"
                            disabled={
                              !targetGroup ||
                              isRunning ||
                              assigningInterventionRecipeId !== null ||
                              assigningInterventionId !== null
                            }
                            onClick={() => void handleAssignInterventionRecipe(tpl)}
                          >
                            {isRunning ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isRunning ? 'Reçete Atanıyor...' : '3 Günlük Reçeteyi Ata'}
                          </GlassActionButton>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

          {/* Özellik 1: Sınıf Yanlış Kutusu Kümeleme — Mikro Müdahale Önerisi */}
          {visibleInterventions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
              Seçili sınıf kapsamında ortak yanlış kutusu kümesi tespit edilmedi. Yukarıdaki ısı haritasından herhangi bir hücreye tıklayarak konu bazlı telafi paketi üretebilirsiniz.
            </div>
          ) : (
            <section
              aria-label="Sınıf mikro müdahale önerileri"
              className="rounded-xl border border-amber-300 bg-amber-50/50 p-6 space-y-4 dark:border-amber-500/35 dark:bg-[#14171f]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Mikro Müdahale Önerisi (Ortak Yanlış Kutusu Kümeleri)
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Aynı konuda zorlanan öğrenciler otomatik gruplanır
                </span>
              </div>

              {interventionError && (
                <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                  {interventionError}
                </p>
              )}
              {interventionNotice && (
                <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  {interventionNotice}
                </p>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                {visibleInterventions.map((item) => {
                  const isAssigning = assigningInterventionId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#252d3d] dark:bg-[#0d1017]"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-sky-800 dark:text-sky-300">
                            {item.grupAdi} · {item.dersAdi}
                          </span>
                          <span className="rounded bg-amber-100 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                            {item.studentCount} öğrenci
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {item.konu}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Öğrenciler: {item.studentNames.join(', ')}
                        </p>
                        {item.reason && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.reason}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            const struggling = item.studentIds.map((id, idx) => ({
                              userId: id,
                              adSoyad: item.studentNames[idx] ?? `Öğrenci #${id}`,
                            }));
                            setRemedialDefaultGroupId(item.grupId);
                            setRemedialTarget({
                              subject: item.dersAdi,
                              topicId: `micro-${item.id}`,
                              topicName: item.konu,
                              strugglingStudents: struggling,
                            });
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          Telafi Paketi Üret
                        </GlassActionButton>
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="md"
                          disabled={
                            assigningTestInterventionId === item.id ||
                            assigningTestInterventionId !== null ||
                            assigningInterventionId !== null
                          }
                          onClick={() => void handleAssignMicroTest(item)}
                        >
                          {assigningTestInterventionId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {assigningTestInterventionId === item.id
                            ? 'Test Atanıyor...'
                            : 'Telafi Testi / Ödevi Ata'}
                        </GlassActionButton>
                        {onAssignStudyBlocks && (
                          <GlassActionButton
                            type="button"
                            variant="sky"
                            size="md"
                            disabled={
                              isAssigning ||
                              assigningInterventionId !== null ||
                              assigningTestInterventionId !== null
                            }
                            onClick={() => void handleAssignMicroIntervention(item)}
                          >
                            {isAssigning ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isAssigning
                              ? 'Atanıyor...'
                              : `Telafi Bloğu Ata (${item.recommendedDurationDk} dk)`}
                          </GlassActionButton>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <TeacherStudentNotesCard classGroups={classGroups} />
          <CoachingPrescriptionCard
            classGroups={classGroups}
            onAssignStudyBlocks={onAssignStudyBlocks}
          />
          <BalancedStudyGroupsCard
            classGroups={classGroups}
            studentDetailsById={studentDetailsById}
          />
          <ClassCommonTrapsAgendaCard
            classGroups={classGroups}
            selectedGroupId={selectedGroupId}
            studentDetailsById={studentDetailsById}
            onAssignTopicBlock={onAssignStudyBlocks}
          />
        </div>
      )}

      {activeSection === 'classes' && (
        <div className="space-y-5">
          <GlassSegmentedControl<TeacherClassesTab>
            ariaLabel="Sınıf yönetimi kategorileri"
            roleMode="tablist"
            layout="wrap"
            value={classesTab}
            onChange={setClassesTab}
            options={[
              { id: 'roster', label: 'Sınıf & Yoklama' },
              { id: 'sprint', label: 'Nabız & Takım Sprinti' },
              { id: 'goals', label: 'Maraton & Çakışma' },
            ]}
          />

          {classesTab === 'roster' && (
            <div className="space-y-4">
              <ClassGroupsView
                role="ogretmen"
                teacherSection="classes"
                groups={classGroups}
                onCreateGroup={onCreateGroup}
                onUpdateGroup={onUpdateGroup}
                onDeleteGroup={onDeleteGroup}
                onRemoveStudentFromGroup={onRemoveStudentFromGroup}
                onJoinGroup={onJoinGroup}
                onCreateAssignment={onCreateAssignment}
                onUpdateAssignment={onUpdateAssignment}
                onDeleteAssignment={onDeleteAssignment}
                onSubmitAssignment={onSubmitAssignment}
                onGradeSubmission={onGradeSubmission}
                onCreateAnnouncement={onCreateAnnouncement}
                onDeleteAnnouncement={onDeleteAnnouncement}
                hasActiveAiProvider={hasActiveAiProvider}
                onAnalyzeAssignment={onAnalyzeAssignment}
                onFetchStudentDetail={onFetchStudentDetail}
                onAssignStudyBlocks={onAssignStudyBlocks}
                pilotStats={reconciledStats}
                preferEdge={authMode === 'supabase'}
                onPrepareParentMessage={onPrepareParentMessage}
                teacherTemplates={teacherTemplates}
                onSaveTeacherTemplate={onSaveTeacherTemplate}
                onDeleteTeacherTemplate={onDeleteTeacherTemplate}
                onShareTeacherTemplate={onShareTeacherTemplate}
                onImportTeacherTemplateByCode={onImportTeacherTemplateByCode}
              />
              {classGroups.length > 0 && (
                <CollapsibleToolCard
                  title="Sınıf Yoklama & Ödev Hatırlatma"
                  summary={`${classGroups.length} sınıf için katılım durumunu işaretle ve eksik ödeve tek tıkla blok ata.`}
                  defaultOpen
                >
                  <ClassAttendancePanel
                    classGroups={classGroups}
                    onSendMissingReminderBlocks={async ({ grupId, studentIds, subject }) => {
                      if (!onAssignStudyBlocks || studentIds.length === 0) return;
                      const start = new Date();
                      start.setHours(18, 0, 0, 0);
                      for (const sid of studentIds) {
                        await onAssignStudyBlocks({
                          grupId,
                          targetStudentUserId: sid,
                          dersAdi: subject,
                          konuNotu: 'Ödev tamamlama hatırlatması',
                          baslangicZamani: start.toISOString(),
                          sureDk: 30,
                          molaDk: 5,
                        });
                      }
                    }}
                  />
                </CollapsibleToolCard>
              )}
            </div>
          )}

          {classesTab === 'sprint' && (
            <div className="space-y-4">
              {classGroups.length > 0 ? (
                <>
                  <TeacherClassSprintCard
                    classGroups={classGroups}
                    selectedGroupId={selectedGroupId}
                  />
                  <TeacherClassPulsePanel
                    classKey={`class_${
                      selectedGroupId !== 'all' &&
                      classGroups.some((g) => g.grupId === selectedGroupId)
                        ? selectedGroupId
                        : classGroups[0].grupId
                    }`}
                  />
                </>
              ) : (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300">
                  Nabız ve takım sprinti için önce bir sınıf grubu oluşturun.
                </p>
              )}
            </div>
          )}

          {classesTab === 'goals' && (
            <div className="space-y-4">
              {classGroups.length > 0 && (() => {
                const activeClassGroup =
                  selectedGroupId !== 'all'
                    ? classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0]
                    : null;
                const marathonScopeGroup = activeClassGroup ?? classGroups[0];
                const marathonMinutes = activeClassGroup
                  ? (() => {
                      const stat = reconciledStats?.sinifBazliIstatistikler?.[activeClassGroup.grupId];
                      const memberCount = (activeClassGroup.uyeler ?? []).length;
                      return memberCount === 0
                        ? 0
                        : Math.round((stat?.ortalamaHaftalikOdakDk ?? 0) * memberCount);
                    })()
                  : classGroups.reduce((sum, g) => {
                      const stat = reconciledStats?.sinifBazliIstatistikler?.[g.grupId];
                      const memberCount = (g.uyeler ?? []).length;
                      if (memberCount === 0) return sum;
                      return sum + Math.round((stat?.ortalamaHaftalikOdakDk ?? 0) * memberCount);
                    }, 0);
                return (
                  <TeamFocusMarathonCard
                    scopeKey={`class_${marathonScopeGroup.grupId}`}
                    teamName={
                      activeClassGroup
                        ? activeClassGroup.grupAdi
                        : classGroups.length > 1
                          ? `${classGroups.length} Sınıf Ortak`
                          : classGroups[0].grupAdi
                    }
                    completedMinutes={marathonMinutes}
                    canEditGoal
                  />
                );
              })()}
              <CollapsibleToolCard
                title="Zümre / Ortak Sınav Çakışma Radarı"
                summary="Diğer branşların yazılı ve proje tarihlerini kontrol edip aşırı yüklenmeyi önle."
                defaultOpen
              >
                <CrossSubjectExamClashRadar teacherUid={profile.uid} />
              </CollapsibleToolCard>
            </div>
          )}
        </div>
      )}

      {/* D4: Ödevler veya Duyuru & Blok Ata */}
      {(activeSection === 'assignments' ||
        activeSection === 'announcements') && (
        <ClassGroupsView
          role="ogretmen"
          teacherSection={
            activeSection === 'assignments' ? 'assignments' : 'announcements'
          }
          groups={classGroups}
          onCreateGroup={onCreateGroup}
          onUpdateGroup={onUpdateGroup}
          onDeleteGroup={onDeleteGroup}
          onRemoveStudentFromGroup={onRemoveStudentFromGroup}
          onJoinGroup={onJoinGroup}
          onCreateAssignment={onCreateAssignment}
          onUpdateAssignment={onUpdateAssignment}
          onDeleteAssignment={onDeleteAssignment}
          onSubmitAssignment={onSubmitAssignment}
          onGradeSubmission={onGradeSubmission}
          onCreateAnnouncement={onCreateAnnouncement}
          onDeleteAnnouncement={onDeleteAnnouncement}
          hasActiveAiProvider={hasActiveAiProvider}
          onAnalyzeAssignment={onAnalyzeAssignment}
          onFetchStudentDetail={onFetchStudentDetail}
          onAssignStudyBlocks={onAssignStudyBlocks}
          pilotStats={reconciledStats}
          preferEdge={authMode === 'supabase'}
          onPrepareParentMessage={onPrepareParentMessage}
          teacherTemplates={teacherTemplates}
          onSaveTeacherTemplate={onSaveTeacherTemplate}
          onDeleteTeacherTemplate={onDeleteTeacherTemplate}
          onShareTeacherTemplate={onShareTeacherTemplate}
          onImportTeacherTemplateByCode={onImportTeacherTemplateByCode}
        />
      )}

      {activeSection === 'assignments' && (
        <div className="space-y-6">
          <RecurringHomeworkTemplateCard
            teacherUid={profile.uid}
            classGroups={classGroups}
            onCreateAssignment={onCreateAssignment}
            onUpdateAssignment={onUpdateAssignment}
          />
          <DailyHomeworkQuotaCard
            classGroups={classGroups}
            onUpdateAssignment={onUpdateAssignment}
          />
          <AssignmentRubricBuilderCard teacherUid={profile.uid} />
        </div>
      )}

      {/* Veli ↔ Öğretmen Mesajlaşma / Bildirim Kutusu */}
      {activeSection === 'messages' && (
      <section
        aria-label="Veli mesajlaşma ve bildirim kutusu"
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Veli Mesajlaşma &amp; Bildirim Kutusu ({parentTeacherMessages.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Velilerden gelen notları görüntüleyin ve öğrenci bazlı bilgilendirme gönderin
          </span>
        </div>

        {onSendParentTeacherMessage && (
          <form
            noValidate
            onSubmit={handleSendMessageToParent}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="grid gap-2 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="teacher-msg-student"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  İlgili Öğrenci
                </label>
                <select
                  id="teacher-msg-student"
                  value={msgTargetStudentId || String(uniqueStudents[0]?.userId ?? '')}
                  onChange={(e) => setMsgTargetStudentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
                >
                  {uniqueStudents.length === 0 ? (
                    <option value="">Kayıtlı öğrenci yok</option>
                  ) : (
                    uniqueStudents.map((st) => (
                      <option key={st.userId} value={String(st.userId)}>
                        {st.adSoyad}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label
                  htmlFor="teacher-msg-title"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  Konu (Opsiyonel)
                </label>
                <input
                  id="teacher-msg-title"
                  type="text"
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                  placeholder="Örn: Haftalık Tekrar Önerisi"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="teacher-msg-body"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  Veliye Mesaj
                </label>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="teacher-msg-body"
                    type="text"
                    value={msgBody}
                    onChange={(e) => {
                      setMsgBody(e.target.value);
                      if (msgError) setMsgError(null);
                      if (msgSuccess) setMsgSuccess(null);
                    }}
                    placeholder="Örn: Deneme sonrası Matematik bloklarını artırdık, evde takip edebiliriz."
                    className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[40px]"
                  />
                  <GlassActionButton
                    type="submit"
                    variant="sky"
                    size="md"
                    disabled={isSendingMsg}
                  >
                    {isSendingMsg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {isSendingMsg ? 'Gönderiliyor...' : 'Veliye Gönder'}
                  </GlassActionButton>
                </div>
              </div>
            </div>
            {msgError && (
              <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                {msgError}
              </p>
            )}
            {msgSuccess && (
              <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                {msgSuccess}
              </p>
            )}
          </form>
        )}

        {parentTeacherMessages.length === 0 ? (
          <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
            Henüz velilerden gelen veya gönderilen bir mesaj yok.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
            {parentTeacherMessages.map((msg) => {
              const isFromTeacher = msg.gonderenRol === 'ogretmen';
              return (
                <div
                  key={msg.mesajId}
                  className="flex flex-col gap-1.5 px-4 py-3 text-xs dark:bg-[#07090d]"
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
                  <p className="leading-relaxed text-slate-700 dark:text-slate-200">{msg.icerik}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {activeSection === 'messages' && <TeacherAppointmentsCard />}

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
                  Öğretmen
                </dd>
              </div>
            </dl>
          </section>

          <UiDensityPreferenceCard userKey={profile.uid} />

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
      <RemedialPackageBuilderModal
        isOpen={remedialTarget !== null}
        initialTarget={remedialTarget}
        classGroups={classGroups}
        defaultGroupId={remedialDefaultGroupId}
        preferEdge={authMode === 'supabase'}
        onCreateAssignment={onCreateAssignment}
        onAssignStudyBlocks={onAssignStudyBlocks}
        onClose={() => setRemedialTarget(null)}
      />

      <ExitTicketModal
        isOpen={exitTicketTarget !== null}
        initialTarget={exitTicketTarget}
        classGroups={classGroups}
        defaultGroupId={exitTicketDefaultGroupId}
        preferEdge={authMode === 'supabase'}
        onCreateAssignment={onCreateAssignment}
        onClose={() => setExitTicketTarget(null)}
      />

      {showTeacherReportModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="teacher-report-title"
            onClick={() => setShowTeacherReportModal(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
          >
          <div
            id="teacher-report-card"
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl shadow-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500 print:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-[#1f2633]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  TimeCoach AI · Öğretmen &amp; Sınıf Gelişim Karnesi
                </p>
                <h2
                  id="teacher-report-title"
                  className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  {teacherPrintableReport.groupName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Öğretmen: {teacherPrintableReport.teacherName} · {teacherPrintableReport.generatedAtLabel}
                </p>
              </div>
              <GlassActionButton
                type="button"
                variant="secondary"
                iconOnly
                onClick={() => setShowTeacherReportModal(false)}
                aria-label="Öğretmen karnesini kapat"
                className="print:hidden"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Öğrenci Sayısı</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                    {teacherPrintableReport.totalStudents}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Ort. Tamamlanma</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    %{teacherPrintableReport.avgCompletionPct}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Ort. Odak / Hafta</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-800 dark:text-sky-300">
                    {teacherPrintableReport.avgWeeklyFocusDk} dk
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Erken Uyarı</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                    {teacherPrintableReport.earlyWarningCount} öğrenci
                  </p>
                </div>
              </div>

              {teacherPrintableReport.subjectBreakdown.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-[#1f2633]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 dark:bg-[#07090d] dark:text-slate-300">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Ders</th>
                        <th className="px-3.5 py-2.5 font-semibold">Tamamlanan / Planlı</th>
                        <th className="px-3.5 py-2.5 font-semibold">Oran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#1f2633]">
                      {teacherPrintableReport.subjectBreakdown.map((row) => (
                        <tr key={row.dersAdi} className="bg-white dark:bg-[#11161f]">
                          <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                            {row.dersAdi}
                          </td>
                          <td className="px-3.5 py-2 font-mono-tabular text-slate-600 dark:text-slate-300">
                            {row.tamamlananSayisi} / {row.blokSayisi}
                          </td>
                          <td className="px-3.5 py-2 font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                            %{row.pct}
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
                  onClick={handleDownloadClassReport}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  HTML İndir
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handlePrintTeacherReport}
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

      {showGoalProposalModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="teacher-goal-proposal-title"
            onClick={() => !proposalBusy && setShowGoalProposalModal(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
          >
          <form
            noValidate
            onSubmit={handleSubmitGoalProposal}
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
              <h2
                id="teacher-goal-proposal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Öğrenci &amp; Veli İçin Ortak Hedef Öner
              </h2>
              <GlassActionButton
                variant="secondary"
                iconOnly
                disabled={proposalBusy}
                onClick={() => setShowGoalProposalModal(false)}
                aria-label="Ortak hedef penceresini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Önerdiğiniz haftalık hedef hem velinin sözleşme kutusuna hem de öğrencinin program ekranına onay talebi olarak iletilir.
              </p>

              {proposalError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200">
                  {proposalError}
                </p>
              )}

              <div>
                <label htmlFor="proposal-student-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Öğrenci
                </label>
                <select
                  id="proposal-student-select"
                  value={proposalStudentId || String(uniqueStudents[0]?.userId ?? '')}
                  onChange={(e) => setProposalStudentId(e.target.value)}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  {uniqueStudents.map((st) => (
                    <option key={st.userId} value={String(st.userId)}>
                      {st.adSoyad}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="proposal-minutes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Önerilen Haftalık Odak (dk)
                  </label>
                  <input
                    id="proposal-minutes"
                    type="number"
                    min={60}
                    max={3000}
                    step={30}
                    value={proposalGoalMinutes}
                    onChange={(e) => setProposalGoalMinutes(Number(e.target.value))}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="proposal-blocks" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Önerilen Blok Sayısı
                  </label>
                  <input
                    id="proposal-blocks"
                    type="number"
                    min={1}
                    max={50}
                    value={proposalGoalBlocks}
                    onChange={(e) => setProposalGoalBlocks(Number(e.target.value))}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="proposal-reward" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ödül Önerisi (Opsiyonel)
                </label>
                <input
                  id="proposal-reward"
                  type="text"
                  value={proposalReward}
                  onChange={(e) => setProposalReward(e.target.value)}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="proposal-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Öğretmen Gerekçe / Koçluk Notu
                </label>
                <input
                  id="proposal-note"
                  type="text"
                  value={proposalNote}
                  onChange={(e) => setProposalNote(e.target.value)}
                  placeholder="Örn: Deneme temposunu korumak için 3 ek Matematik bloğu öneriyorum."
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <GlassActionButton
                  variant="secondary"
                  size="md"
                  disabled={proposalBusy}
                  onClick={() => setShowGoalProposalModal(false)}
                >
                  İptal
                </GlassActionButton>
                <GlassActionButton
                  type="submit"
                  variant="primary"
                  size="md"
                  data-testid="submit-teacher-goal-proposal-btn"
                  disabled={proposalBusy}
                >
                  {proposalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Ortak Hedefi Gönder
                </GlassActionButton>
              </div>
            </div>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
}
