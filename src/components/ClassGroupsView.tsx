// src/components/ClassGroupsView.tsx
// D4: Sınıf / Dershane Grupları — Öğretmen grup kurar ve ödev/test atar;
// öğrenci kodla katılıp metin/fotoğraf/PDF cevap yükler; öğretmen değerlendirip not ve geri bildirim verir.

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { QrInviteButton } from './ParentTeacherExpansionTools';
import {
  Activity,
  BookCheck,
  BookmarkPlus,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Clock,
  Cloud,
  Copy,
  Download,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  GraduationCap,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type {
  AssignmentAiReviewResult,
  ClassAssignmentSubmission,
  ClassGroupSummary,
  InteractiveQuizAttempt,
  StructuredQuizPayload,
  TeacherPilotStats,
  TeacherStudentDetail,
  UserRole,
} from '../types/timecoach';
import type { TwinQuestionResponsePayload } from '../lib/aiV2Schemas';
import { callTwinQuestionAi } from '../lib/v2Service';
import {
  analyzeAssignmentQuestionDistractors,
  buildInteractiveSubmissionSummaryText,
  gradeInteractiveQuizAttempt,
} from '../utils/coachingSuite2';
import { formatDateTime24h, formatTime24h } from '../utils/timeFormat';
import {
  ASSIGNMENT_DURATION_OPTIONS,
  computeAssignmentDurationReality,
  readAssignmentDurationFeedback,
  readCrossSubjectExams,
  recordAssignmentDurationFeedback,
} from '../utils/focusCoachingSuite3';
import { detectAssignmentDateClash } from '../utils/advancedSuite';
import { isValidYmdDate, toYmdLocal } from '../utils/academicFeatures';
import {
  buildClassAssignmentMatrix,
  buildMissingAssignmentReminderDraft,
} from '../utils/coachingInsights';
import {
  buildParentMeetingBrief,
  buildParentMeetingBriefHtml,
  computeWorkloadCalibration,
} from '../utils/roleEnhancements';
import { formatModelNameAscii, formatScoreDisplay } from '../utils/crossRoleSync';
import { readFileAsDataUrlWithRetry, validatePickedFile } from '../utils/fileReaderRetry';
import { validateTeacherGradeInput } from '../utils/gradingValidation';
import {
  validateAnnouncementInput,
  validateAssignmentInput,
  validateClassGroupInput,
  validateJoinGroupCodeInput,
} from '../utils/formValidation';
import { toDateInputValue, validateAssignmentDueDate } from '../utils/phase3Features';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
} from './GlassMotionControls';
import { TimePicker24h } from './TimePicker24h';
import {
  addTeacherTemplate,
  deleteTeacherTemplate,
  importLocalZumreTemplate,
  loadTeacherTemplates,
  shareLocalZumreTemplate,
  type TeacherTemplateItem,
} from '../utils/teacherTemplates';

export type TeacherGroupSection = 'all' | 'classes' | 'assignments' | 'announcements';

interface ClassGroupsViewProps {
  role: UserRole;
  currentUserKey?: string;
  teacherSection?: TeacherGroupSection;
  groups: ClassGroupSummary[];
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
  hasActiveAiProvider?: boolean;
  preferEdge?: boolean;
  onAnalyzeAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    submissions: ClassAssignmentSubmission[];
    useAi?: boolean;
  }) => Promise<AssignmentAiReviewResult>;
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
  pilotStats?: TeacherPilotStats | null;
  onPrepareParentMessage?: (draft: {
    studentId: number;
    title: string;
    body: string;
  }) => void;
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

export function ClassGroupsView({
  role,
  currentUserKey = 'self',
  teacherSection = 'all',
  groups,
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
  hasActiveAiProvider = false,
  preferEdge = false,
  onAnalyzeAssignment,
  onFetchStudentDetail,
  onAssignStudyBlocks,
  pilotStats = null,
  onPrepareParentMessage,
  teacherTemplates,
  onSaveTeacherTemplate,
  onDeleteTeacherTemplate,
  onShareTeacherTemplate,
  onImportTeacherTemplateByCode,
}: ClassGroupsViewProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [groupFormError, setGroupFormError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [joinFormError, setJoinFormError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [durationFeedbackTick, setDurationFeedbackTick] = useState(0);
  const [failedAttachmentRetry, setFailedAttachmentRetry] = useState<{
    file: File;
    onLoaded: (file: { url: string; name: string }) => void;
  } | null>(null);

  // Öğretmen sınıf düzenleme / silme / üye çıkarma durumları
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [editingGroupError, setEditingGroupError] = useState<string | null>(null);
  const [isUpdatingGroup, setIsUpdatingGroup] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null);
  const [pendingDeleteGroup, setPendingDeleteGroup] = useState<{
    grupId: number;
    grupAdi: string;
  } | null>(null);
  const [collapsedRosterByGroup, setCollapsedRosterByGroup] = useState<Record<number, boolean>>({});
  const [removingMemberUserId, setRemovingMemberUserId] = useState<number | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState<{
    grupId: number;
    grupAdi: string;
    userId: number;
    adSoyad: string;
  } | null>(null);

  // Öğretmen yeni ödev formu & şablon kütüphanesi
  const [assignGroupId, setAssignGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [selectedAssignGroupIds, setSelectedAssignGroupIds] = useState<number[]>(() =>
    groups[0] ? [groups[0].grupId] : []
  );
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('');
  const [assignFile, setAssignFile] = useState<{ url: string; name: string } | null>(null);
  const [assignFormError, setAssignFormError] = useState<string | null>(null);
  const [assignSuccessNotice, setAssignSuccessNotice] = useState<string | null>(null);
  const [templates, setTemplates] = useState<TeacherTemplateItem[]>(
    () => teacherTemplates ?? loadTeacherTemplates()
  );
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [zumreImportCode, setZumreImportCode] = useState('');
  const [zumreBusy, setZumreBusy] = useState(false);
  const [zumreError, setZumreError] = useState<string | null>(null);
  const [sharingTemplateId, setSharingTemplateId] = useState<string | null>(null);

  useEffect(() => {
    if (teacherTemplates) {
      setTemplates(teacherTemplates);
    }
  }, [teacherTemplates]);

  // Öğretmen ödev düzenleme / silme durumları
  const [editingOdevId, setEditingOdevId] = useState<number | null>(null);
  const [editOdevTitle, setEditOdevTitle] = useState('');
  const [editOdevDesc, setEditOdevDesc] = useState('');
  const [editOdevDueDate, setEditOdevDueDate] = useState('');
  const [editOdevError, setEditOdevError] = useState<string | null>(null);
  const [isUpdatingOdev, setIsUpdatingOdev] = useState(false);
  const [deletingOdevId, setDeletingOdevId] = useState<number | null>(null);
  const [pendingDeleteAssignment, setPendingDeleteAssignment] = useState<{
    odevId: number;
    baslik: string;
  } | null>(null);

  // Öğretmen yeni sınıf duyurusu formu
  const [annGroupId, setAnnGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'sinav_hatirlatma'>('normal');
  const [annFormError, setAnnFormError] = useState<string | null>(null);

  // Öğrenci cevap formu
  const [answerTextByOdev, setAnswerTextByOdev] = useState<Record<number, string>>({});
  const [answerFileByOdev, setAnswerFileByOdev] = useState<
    Record<number, { url: string; name: string }>
  >({});

  // Öğretmen not/geri bildirim formu
  const [gradeByCevap, setGradeByCevap] = useState<Record<number, string>>({});
  const [feedbackByCevap, setFeedbackByCevap] = useState<Record<number, string>>({});
  const [gradeErrorByCevap, setGradeErrorByCevap] = useState<Record<number, string>>({});

  // Eşzamanlı gönderim kilitleri
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isJoiningGroup, setIsJoiningGroup] = useState(false);
  const [isCreatingAssign, setIsCreatingAssign] = useState(false);
  const [isCreatingAnn, setIsCreatingAnn] = useState(false);
  const [submittingOdevId, setSubmittingOdevId] = useState<number | null>(null);
  const [gradingCevapId, setGradingCevapId] = useState<number | null>(null);
  const [deletingAnnId, setDeletingAnnId] = useState<number | null>(null);
  const [pendingDeleteAnnouncement, setPendingDeleteAnnouncement] = useState<{
    grupId: number;
    duyuruId: number;
    baslik: string;
  } | null>(null);
  const [analyzingOdevId, setAnalyzingOdevId] = useState<number | null>(null);
  const [aiReviewByOdev, setAiReviewByOdev] = useState<Record<number, AssignmentAiReviewResult>>({});
  const [appliedDraftByCevap, setAppliedDraftByCevap] = useState<Record<number, boolean>>({});
  const [remindingMatrixGroupId, setRemindingMatrixGroupId] = useState<number | null>(null);
  const [matrixReminderNoticeByGroup, setMatrixReminderNoticeByGroup] = useState<Record<number, string>>({});

  // #3 Öğrenci interaktif çıkış/telafi testi durumları
  const [openQuizOdevId, setOpenQuizOdevId] = useState<number | null>(null);
  const [quizAnswersByOdev, setQuizAnswersByOdev] = useState<Record<number, number[]>>({});
  const [quizErrorByOdev, setQuizErrorByOdev] = useState<Record<number, string>>({});

  // #9 Öğretmen soru bazlı çeldirici -> ikiz soru durumları
  const [twinLoadingKey, setTwinLoadingKey] = useState<string | null>(null);
  const [twinPreviewByKey, setTwinPreviewByKey] = useState<Record<string, TwinQuestionResponsePayload>>({});
  const [twinErrorByKey, setTwinErrorByKey] = useState<Record<string, string>>({});
  const [twinAssigningKey, setTwinAssigningKey] = useState<string | null>(null);
  const [twinAssignedNoticeByKey, setTwinAssignedNoticeByKey] = useState<Record<string, string>>({});

  // Öğretmen haftalık çalışma bloğu atama formu
  const [blockGroupId, setBlockGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [blockTargetStudentId, setBlockTargetStudentId] = useState<string>('all');
  const [blockDersAdi, setBlockDersAdi] = useState('Matematik');
  const [blockKonuNotu, setBlockKonuNotu] = useState('');
  const [blockDate, setBlockDate] = useState(() => toYmdLocal(new Date()));
  const [blockTime, setBlockTime] = useState('17:00');
  const [blockSureDk, setBlockSureDk] = useState(50);
  const [blockFormError, setBlockFormError] = useState<string | null>(null);
  const [blockFormSuccess, setBlockFormSuccess] = useState<string | null>(null);
  const [isAssigningBlocks, setIsAssigningBlocks] = useState(false);
  const [assigningRecipeId, setAssigningRecipeId] = useState<string | null>(null);

  // Öğrenci Detay modal durumu
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [studentDetail, setStudentDetail] = useState<TeacherStudentDetail | null>(null);
  const [detailGroupId, setDetailGroupId] = useState<number | null>(null);
  const [showMeetingBrief, setShowMeetingBrief] = useState(false);
  const [copiedBriefDraft, setCopiedBriefDraft] = useState(false);
  const [quickDers, setQuickDers] = useState('Matematik');
  const [quickKonu, setQuickKonu] = useState('');
  const [quickDate, setQuickDate] = useState(() => toYmdLocal(new Date()));
  const [quickTime, setQuickTime] = useState('18:00');
  const [quickSure, setQuickSure] = useState(45);
  const [quickAssigning, setQuickAssigning] = useState(false);
  const [quickMsg, setQuickMsg] = useState<string | null>(null);
  const [showCreateGroupForm, setShowCreateGroupForm] = useState(() => groups.length === 0);
  const [showCreateAssignForm, setShowCreateAssignForm] = useState(
    () => groups.reduce((acc, g) => acc + g.assignments.length, 0) === 0
  );
  const [announcementToolTab, setAnnouncementToolTab] = useState<'announcement' | 'study_block'>(
    'announcement'
  );

  const createGroupLockRef = useRef(false);
  const joinGroupLockRef = useRef(false);
  const assignLockRef = useRef(false);
  const annLockRef = useRef(false);
  const submitOdevLockRef = useRef(false);
  const gradeLockRef = useRef(false);
  const deleteAnnLockRef = useRef(false);
  const analyzeLockRef = useRef(false);
  const assignBlocksLockRef = useRef(false);

  useEffect(() => {
    const firstId = groups[0]?.grupId ?? 0;
    if (groups.length === 0) {
      if (assignGroupId !== 0) setAssignGroupId(0);
      if (selectedAssignGroupIds.length > 0) setSelectedAssignGroupIds([]);
      if (annGroupId !== 0) setAnnGroupId(0);
      if (blockGroupId !== 0) setBlockGroupId(0);
      return;
    }
    const validIds = new Set(groups.map((g) => g.grupId));
    setSelectedAssignGroupIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      if (filtered.length > 0) return filtered;
      return firstId ? [firstId] : [];
    });
    if (!groups.some((g) => g.grupId === assignGroupId)) setAssignGroupId(firstId);
    if (!groups.some((g) => g.grupId === annGroupId)) setAnnGroupId(firstId);
    if (!groups.some((g) => g.grupId === blockGroupId)) setBlockGroupId(firstId);
  }, [groups, assignGroupId, annGroupId, blockGroupId]);

  useEffect(() => {
    if (!detailModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [detailModalOpen]);

  const processAttachmentFile = (
    file: File,
    onLoaded: (file: { url: string; name: string }) => void
  ) => {
    setLocalError(null);
    const check = validatePickedFile(file, {
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      maxBytes: 1_200_000,
      invalidTypeMessage: 'Yalnızca JPEG, PNG, WebP veya PDF dosyası yükleyebilirsiniz.',
      oversizeMessage: 'Dosya boyutu en fazla 1.2 MB olabilir.',
    });
    if (!check.ok) {
      setFailedAttachmentRetry(null);
      setLocalError(check.error ?? 'Dosya seçilemedi.');
      return;
    }

    readFileAsDataUrlWithRetry(file, {
      onSuccess: (dataUrl) => {
        setFailedAttachmentRetry(null);
        onLoaded({ url: dataUrl, name: file.name });
      },
      onFailure: (failure) => {
        setFailedAttachmentRetry({ file: failure.file, onLoaded });
        setLocalError(failure.message);
      },
    });
  };

  const readSafeAttachment = (
    e: ChangeEvent<HTMLInputElement>,
    onLoaded: (file: { url: string; name: string }) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processAttachmentFile(file, onLoaded);
    e.target.value = '';
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (createGroupLockRef.current) return;
    setLocalError(null);
    setGroupFormError(null);
    const check = validateClassGroupInput(newGroupName);
    if (!check.ok) {
      setGroupFormError(check.error ?? 'Sınıf grubu adı zorunludur.');
      return;
    }
    createGroupLockRef.current = true;
    setIsCreatingGroup(true);
    try {
      await onCreateGroup(newGroupName.trim());
      setNewGroupName('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sınıf grubu oluşturulamadı.';
      setGroupFormError(msg);
      setLocalError(msg);
    } finally {
      createGroupLockRef.current = false;
      setIsCreatingGroup(false);
    }
  };

  const handleJoinGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (joinGroupLockRef.current) return;
    setLocalError(null);
    setJoinFormError(null);
    const check = validateJoinGroupCodeInput(joinCode);
    if (!check.ok) {
      setJoinFormError(check.error ?? 'Lütfen öğretmeninden aldığın sınıf davet kodunu gir.');
      return;
    }
    joinGroupLockRef.current = true;
    setIsJoiningGroup(true);
    try {
      await onJoinGroup(joinCode.trim());
      setJoinCode('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sınıfa katılınamadı.';
      setJoinFormError(msg);
      setLocalError(msg);
    } finally {
      joinGroupLockRef.current = false;
      setIsJoiningGroup(false);
    }
  };

  const toggleAssignGroupSelection = (grupId: number) => {
    setAssignFormError(null);
    setAssignSuccessNotice(null);
    setSelectedAssignGroupIds((prev) => {
      const next = prev.includes(grupId)
        ? prev.filter((id) => id !== grupId)
        : [...prev, grupId];
      if (next[0]) setAssignGroupId(next[0]);
      return next;
    });
  };

  const handleToggleAllAssignGroups = () => {
    setAssignFormError(null);
    setAssignSuccessNotice(null);
    if (selectedAssignGroupIds.length === groups.length) {
      const firstId = groups[0]?.grupId;
      setSelectedAssignGroupIds(firstId ? [firstId] : []);
      if (firstId) setAssignGroupId(firstId);
    } else {
      const allIds = groups.map((g) => g.grupId);
      setSelectedAssignGroupIds(allIds);
      if (allIds[0]) setAssignGroupId(allIds[0]);
    }
  };

  const handleSaveAssignmentTemplate = async () => {
    setAssignFormError(null);
    setTemplateNotice(null);
    setZumreError(null);
    if (!assignTitle.trim()) {
      setAssignFormError('Şablon olarak kaydetmek için önce ödev başlığını yazın.');
      return;
    }
    const draft = {
      kind: 'assignment' as const,
      name: assignTitle.trim(),
      title: assignTitle.trim(),
      description: assignDesc.trim() || 'Sınıf ödev/test çalışması',
    };
    if (onSaveTeacherTemplate) {
      const nextList = await onSaveTeacherTemplate(draft);
      setTemplates(nextList);
    } else {
      const nextList = addTeacherTemplate(draft);
      setTemplates(nextList);
    }
    setShowTemplateLibrary(true);
    setTemplateNotice(`"${assignTitle.trim()}" şablon kütüphanesine kaydedildi.`);
  };

  const handleApplyAssignmentTemplate = (tpl: TeacherTemplateItem) => {
    setAssignTitle(tpl.title);
    setAssignDesc(tpl.description);
    setAssignFormError(null);
    setAssignSuccessNotice(null);
    setTemplateNotice(`"${tpl.name}" şablonu forma yüklendi.`);
  };

  const handleDeleteAssignmentTemplate = async (tpl: TeacherTemplateItem) => {
    if (onDeleteTeacherTemplate) {
      await onDeleteTeacherTemplate(tpl.id);
      setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
    } else {
      const nextList = deleteTeacherTemplate(tpl.id);
      setTemplates(nextList);
    }
    setTemplateNotice(`"${tpl.name}" şablonu kaldırıldı.`);
  };

  const handleShareZumreTemplate = async (tpl: TeacherTemplateItem) => {
    setSharingTemplateId(tpl.id);
    setZumreError(null);
    try {
      const result = onShareTeacherTemplate
        ? await onShareTeacherTemplate(tpl)
        : shareLocalZumreTemplate(tpl);
      setTemplates(result.templates);
      navigator.clipboard?.writeText(result.shareCode).catch(() => undefined);
      setTemplateNotice(`Zümre paylaşım kodu üretildi ve kopyalandı: ${result.shareCode}`);
    } catch (err) {
      setZumreError(err instanceof Error ? err.message : 'Zümre paylaşım kodu üretilemedi.');
    } finally {
      setSharingTemplateId(null);
    }
  };

  const handleImportZumreTemplate = async () => {
    if (zumreBusy) return;
    setZumreError(null);
    setTemplateNotice(null);
    const clean = zumreImportCode.trim().toUpperCase();
    if (!clean) {
      setZumreError('Lütfen bir zümre paylaşım kodu girin (örn. ZMR-TUREV3).');
      return;
    }
    setZumreBusy(true);
    try {
      const res = onImportTeacherTemplateByCode
        ? await onImportTeacherTemplateByCode(clean)
        : importLocalZumreTemplate(clean);
      if (!res.ok) {
        setZumreError(res.error);
        return;
      }
      setTemplates(res.templates);
      setZumreImportCode('');
      setTemplateNotice(`Zümre şablonu içe aktarıldı: "${res.imported.name}"`);
    } catch (err) {
      setZumreError(err instanceof Error ? err.message : 'Zümre şablonu içe aktarılamadı.');
    } finally {
      setZumreBusy(false);
    }
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (assignLockRef.current) return;
    setLocalError(null);
    setAssignFormError(null);
    setAssignSuccessNotice(null);
    const targetGroupIds =
      selectedAssignGroupIds.length > 0
        ? selectedAssignGroupIds
        : assignGroupId
          ? [assignGroupId]
          : groups[0]
            ? [groups[0].grupId]
            : [];
    if (targetGroupIds.length === 0) {
      setAssignFormError('Ödev yayınlamak için en az bir hedef sınıf seçin.');
      return;
    }
    const check = validateAssignmentInput({
      grupId: targetGroupIds[0],
      baslik: assignTitle,
    });
    if (!check.ok) {
      setAssignFormError(
        check.error ?? 'Ödev başlığı ve hedef sınıf grubu seçimi zorunludur.'
      );
      return;
    }
    const dueCheck = validateAssignmentDueDate(assignDueDate);
    if (!dueCheck.ok) {
      setAssignFormError(dueCheck.error ?? 'Geçerli bir son teslim tarihi seçin.');
      return;
    }
    assignLockRef.current = true;
    setIsCreatingAssign(true);
    try {
      const trimmedTitle = assignTitle.trim();
      const trimmedDesc = assignDesc.trim() || undefined;
      for (const targetId of targetGroupIds) {
        await onCreateAssignment({
          grupId: targetId,
          baslik: trimmedTitle,
          aciklama: trimmedDesc,
          dosyaUrl: assignFile?.url ?? null,
          dosyaAdi: assignFile?.name ?? null,
          sonTarih: dueCheck.isoValue,
        });
      }
      setAssignSuccessNotice(
        targetGroupIds.length > 1
          ? `"${trimmedTitle}" ödevi ${targetGroupIds.length} sınıfa toplu olarak yayınlandı.`
          : `"${trimmedTitle}" ödevi seçili sınıfa yayınlandı.`
      );
      setAssignTitle('');
      setAssignDesc('');
      setAssignDueDate('');
      setAssignFile(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ödev atanamadı.';
      setAssignFormError(msg);
      setLocalError(msg);
    } finally {
      assignLockRef.current = false;
      setIsCreatingAssign(false);
    }
  };

  const handleSaveGroupEdit = async (grupId: number) => {
    if (!onUpdateGroup || isUpdatingGroup) return;
    setEditingGroupError(null);
    const check = validateClassGroupInput(editingGroupName);
    if (!check.ok) {
      setEditingGroupError(check.error ?? 'Sınıf grubu adı zorunludur.');
      return;
    }
    setIsUpdatingGroup(true);
    try {
      await onUpdateGroup(grupId, editingGroupName.trim());
      setEditingGroupId(null);
      setEditingGroupName('');
    } catch (err) {
      setEditingGroupError(err instanceof Error ? err.message : 'Sınıf güncellenemedi.');
    } finally {
      setIsUpdatingGroup(false);
    }
  };

  const handleConfirmDeleteGroup = async (grupId: number) => {
    if (!onDeleteGroup || deletingGroupId !== null) return;
    setDeletingGroupId(grupId);
    setLocalError(null);
    try {
      await onDeleteGroup(grupId);
      setPendingDeleteGroup(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sınıf grubu silinemedi.');
    } finally {
      setDeletingGroupId(null);
    }
  };

  const handleConfirmRemoveMember = async (grupId: number, userId: number) => {
    if (!onRemoveStudentFromGroup || removingMemberUserId !== null) return;
    setRemovingMemberUserId(userId);
    setLocalError(null);
    try {
      await onRemoveStudentFromGroup(grupId, userId);
      setPendingRemoveMember(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Öğrenci gruptan çıkarılamadı.');
    } finally {
      setRemovingMemberUserId(null);
    }
  };

  const handleSaveAssignmentEdit = async (odevId: number) => {
    if (!onUpdateAssignment || isUpdatingOdev) return;
    setEditOdevError(null);
    const titleTrimmed = editOdevTitle.trim();
    if (titleTrimmed.length < 2) {
      setEditOdevError('Ödev başlığı en az 2 karakter olmalıdır.');
      return;
    }
    const dueCheck = validateAssignmentDueDate(editOdevDueDate);
    if (!dueCheck.ok) {
      setEditOdevError(dueCheck.error ?? 'Geçerli bir son teslim tarihi seçin.');
      return;
    }
    setIsUpdatingOdev(true);
    try {
      await onUpdateAssignment({
        odevId,
        baslik: titleTrimmed,
        aciklama: editOdevDesc.trim(),
        sonTarih: dueCheck.isoValue,
      });
      setEditingOdevId(null);
    } catch (err) {
      setEditOdevError(err instanceof Error ? err.message : 'Ödev güncellenemedi.');
    } finally {
      setIsUpdatingOdev(false);
    }
  };

  const handleConfirmDeleteAssignment = async (odevId: number) => {
    if (!onDeleteAssignment || deletingOdevId !== null) return;
    setDeletingOdevId(odevId);
    setLocalError(null);
    try {
      await onDeleteAssignment(odevId);
      setPendingDeleteAssignment(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Ödev silinemedi.');
    } finally {
      setDeletingOdevId(null);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!onCreateAnnouncement || annLockRef.current) return;
    setLocalError(null);
    setAnnFormError(null);
    const targetGroupId = annGroupId || groups[0]?.grupId;
    const check = validateAnnouncementInput({
      grupId: targetGroupId,
      baslik: annTitle,
      icerik: annBody,
    });
    if (!check.ok || !targetGroupId) {
      setAnnFormError(
        check.error ?? 'Duyuru başlığı, içeriği ve sınıf grubu seçimi zorunludur.'
      );
      return;
    }
    annLockRef.current = true;
    setIsCreatingAnn(true);
    try {
      await onCreateAnnouncement({
        grupId: targetGroupId,
        baslik: annTitle.trim(),
        icerik: annBody.trim(),
        oncelik: annPriority,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPriority('normal');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Duyuru yayınlanamadı.';
      setAnnFormError(msg);
      setLocalError(msg);
    } finally {
      annLockRef.current = false;
      setIsCreatingAnn(false);
    }
  };

  const handleStudentSubmitAssignment = async (odevId: number) => {
    if (submitOdevLockRef.current) return;
    setLocalError(null);
    const txt = answerTextByOdev[odevId] ?? '';
    const file = answerFileByOdev[odevId];
    if (!txt.trim() && !file) {
      setLocalError('Lütfen çözüm metni yaz veya fotoğraf/PDF yükle.');
      return;
    }
    submitOdevLockRef.current = true;
    setSubmittingOdevId(odevId);
    try {
      await onSubmitAssignment({
        odevId,
        cevapMetni: txt.trim(),
        cevapDosyaUrl: file?.url ?? null,
        cevapDosyaAdi: file?.name ?? null,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Ödev yanıtı gönderilemedi.');
    } finally {
      submitOdevLockRef.current = false;
      setSubmittingOdevId(null);
    }
  };

  const handleStudentSubmitInteractiveQuiz = async (
    odevId: number,
    quiz: StructuredQuizPayload
  ) => {
    if (submitOdevLockRef.current) return;
    setLocalError(null);
    setQuizErrorByOdev((prev) => {
      const next = { ...prev };
      delete next[odevId];
      return next;
    });

    const selected = quizAnswersByOdev[odevId] ?? [];
    const hasMissing = quiz.questions.some(
      (q, idx) =>
        typeof selected[idx] !== 'number' ||
        selected[idx] < 0 ||
        selected[idx] >= q.options.length
    );
    if (hasMissing) {
      setQuizErrorByOdev((prev) => ({
        ...prev,
        [odevId]: 'Lütfen testi göndermeden önce tüm soruları işaretle.',
      }));
      return;
    }

    const attempt = gradeInteractiveQuizAttempt(quiz, selected);
    const summaryText = buildInteractiveSubmissionSummaryText(quiz, attempt);

    submitOdevLockRef.current = true;
    setSubmittingOdevId(odevId);
    try {
      await onSubmitAssignment({
        odevId,
        cevapMetni: summaryText,
        quizAttempt: attempt,
      });
      setOpenQuizOdevId(null);
    } catch (err) {
      setQuizErrorByOdev((prev) => ({
        ...prev,
        [odevId]: err instanceof Error ? err.message : 'İnteraktif test yanıtı gönderilemedi.',
      }));
    } finally {
      submitOdevLockRef.current = false;
      setSubmittingOdevId(null);
    }
  };

  const handleGenerateTwinForDistractor = async (
    odevId: number,
    quiz: StructuredQuizPayload,
    questionIndex: number,
    questionText: string
  ) => {
    const key = `${odevId}:${questionIndex}`;
    if (twinLoadingKey === key) return;
    setTwinLoadingKey(key);
    setTwinErrorByKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      const twin = await callTwinQuestionAi({
        subject: quiz.subject,
        topic: quiz.topicName,
        noteText: questionText,
        preferEdge,
      });
      setTwinPreviewByKey((prev) => ({ ...prev, [key]: twin }));
    } catch (err) {
      setTwinErrorByKey((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : 'İkiz soru üretilemedi.',
      }));
    } finally {
      setTwinLoadingKey(null);
    }
  };

  const handleAssignTwinQuestionHomework = async (params: {
    grupId: number;
    odevId: number;
    odevBaslik: string;
    quiz: StructuredQuizPayload;
    questionIndex: number;
    topWrongLetter: string | null;
    twin: TwinQuestionResponsePayload;
  }) => {
    const key = `${params.odevId}:${params.questionIndex}`;
    if (twinAssigningKey === key) return;
    setTwinAssigningKey(key);
    setTwinErrorByKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      const followUpQuiz: StructuredQuizPayload = {
        kind: 'remedial',
        subject: params.quiz.subject,
        ...(params.quiz.topicId ? { topicId: params.quiz.topicId } : {}),
        topicName: params.quiz.topicName,
        estimatedMinutes: 5,
        questions: [
          {
            q: params.twin.twinQuestion.q,
            options: params.twin.twinQuestion.options,
            correct_index: params.twin.twinQuestion.correct_index,
            explanation: params.twin.twinQuestion.explanation,
          },
        ],
      };
      await onCreateAssignment({
        grupId: params.grupId,
        baslik: `İkiz Soru Pekiştirme · ${params.quiz.topicName}`,
        aciklama: `${params.odevBaslik} S${params.questionIndex + 1} (${params.topWrongLetter ? `en sık çeldirici: ${params.topWrongLetter}` : 'yanlış oranı yüksek soru'}) için paralel ikiz soru.`,
        structuredQuiz: followUpQuiz,
      });
      setTwinAssignedNoticeByKey((prev) => ({
        ...prev,
        [key]: 'İkiz soru sınıfa etkileşimli pekiştirme ödevi olarak atandı.',
      }));
    } catch (err) {
      setTwinErrorByKey((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : 'İkiz soru ödevi atanamadı.',
      }));
    } finally {
      setTwinAssigningKey(null);
    }
  };

  const handleTeacherGrade = async (
    cevapId: number,
    existingGrade: string | null | undefined,
    existingFeedback: string | null | undefined
  ) => {
    if (gradeLockRef.current) return;
    setLocalError(null);
    setGradeErrorByCevap((prev) => {
      if (!prev[cevapId]) return prev;
      const next = { ...prev };
      delete next[cevapId];
      return next;
    });

    const rawGrade = gradeByCevap[cevapId] ?? existingGrade ?? '';
    const rawFeedback = feedbackByCevap[cevapId] ?? existingFeedback ?? '';
    const validation = validateTeacherGradeInput(rawGrade, rawFeedback);
    if (!validation.ok) {
      setGradeErrorByCevap((prev) => ({ ...prev, [cevapId]: validation.error }));
      setLocalError(validation.error);
      return;
    }

    gradeLockRef.current = true;
    setGradingCevapId(cevapId);
    try {
      await onGradeSubmission(
        cevapId,
        validation.notPuan,
        validation.ogretmenGeriBildirimi
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Puanlama kaydedilemedi.';
      setGradeErrorByCevap((prev) => ({ ...prev, [cevapId]: msg }));
      setLocalError(msg);
    } finally {
      gradeLockRef.current = false;
      setGradingCevapId(null);
    }
  };

  const handleDeleteAnnouncement = async (grupId: number, duyuruId: number) => {
    if (!onDeleteAnnouncement || deleteAnnLockRef.current) return;
    deleteAnnLockRef.current = true;
    setDeletingAnnId(duyuruId);
    setLocalError(null);
    try {
      await onDeleteAnnouncement(grupId, duyuruId);
      setPendingDeleteAnnouncement(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Duyuru silinemedi.');
    } finally {
      deleteAnnLockRef.current = false;
      setDeletingAnnId(null);
    }
  };

  const handleAnalyzeAssignment = async (
    odevId: number,
    baslik: string,
    aciklama: string | null | undefined,
    submissions: ClassAssignmentSubmission[]
  ) => {
    if (!onAnalyzeAssignment || analyzeLockRef.current || submissions.length === 0) return;
    analyzeLockRef.current = true;
    setAnalyzingOdevId(odevId);
    setLocalError(null);
    try {
      const review = await onAnalyzeAssignment({
        odevId,
        baslik,
        aciklama: aciklama ?? null,
        submissions,
        useAi: hasActiveAiProvider,
      });
      setAiReviewByOdev((prev) => ({ ...prev, [odevId]: review }));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'AI ön değerlendirme oluşturulamadı.');
    } finally {
      analyzeLockRef.current = false;
      setAnalyzingOdevId(null);
    }
  };

  const applyDraftToForm = (cevapId: number, puan: string, geriBildirim: string) => {
    setGradeByCevap((prev) => ({ ...prev, [cevapId]: puan }));
    setFeedbackByCevap((prev) => ({ ...prev, [cevapId]: geriBildirim }));
    setAppliedDraftByCevap((prev) => ({ ...prev, [cevapId]: true }));
  };

  const handleOpenStudentDetail = async (grupId: number, userId: number) => {
    if (!onFetchStudentDetail) return;
    setDetailGroupId(grupId);
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setQuickMsg(null);
    setShowMeetingBrief(false);
    setCopiedBriefDraft(false);
    try {
      const detail = await onFetchStudentDetail(userId);
      if (!detail) {
        setDetailError('Öğrenci detay kaydı bulunamadı.');
        setStudentDetail(null);
      } else {
        setStudentDetail(detail);
      }
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Öğrenci detayı yüklenemedi.');
      setStudentDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAssignWeeklyBlocks = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAssignStudyBlocks || assignBlocksLockRef.current || isAssigningBlocks) return;
    setBlockFormError(null);
    setBlockFormSuccess(null);
    const targetGroupId = blockGroupId || groups[0]?.grupId;
    if (!targetGroupId) {
      setBlockFormError('Lütfen bir sınıf grubu seçin.');
      return;
    }
    if (!blockDersAdi.trim() || blockDersAdi.trim().length < 2) {
      setBlockFormError('Lütfen en az 2 karakterlik geçerli bir ders adı girin.');
      return;
    }
    if (!isValidYmdDate(blockDate)) {
      setBlockFormError('Lütfen geçerli bir tarih seçin (YYYY-AA-GG).');
      return;
    }
    const parsedBlockStart = new Date(`${blockDate}T${blockTime}:00`);
    if (Number.isNaN(parsedBlockStart.getTime())) {
      setBlockFormError('Başlangıç tarih ve saati geçersiz.');
      return;
    }
    const startIso = parsedBlockStart.toISOString();
    const sure = Math.min(180, Math.max(15, Number(blockSureDk) || 50));
    const targetStudentUserId =
      blockTargetStudentId === 'all' ? null : Number(blockTargetStudentId);

    assignBlocksLockRef.current = true;
    setIsAssigningBlocks(true);
    try {
      const count = await onAssignStudyBlocks({
        grupId: targetGroupId,
        targetStudentUserId,
        dersAdi: blockDersAdi.trim(),
        konuNotu: blockKonuNotu.trim() || undefined,
        baslangicZamani: startIso,
        sureDk: sure,
        molaDk: 10,
      });
      setBlockKonuNotu('');
      setBlockFormSuccess(
        targetStudentUserId
          ? `${blockDersAdi.trim()} bloğu öğrencinin haftalık programına eklendi.`
          : `${blockDersAdi.trim()} bloğu ${count} sınıf öğrencisinin haftalık programına atandı.`
      );
    } catch (err) {
      setBlockFormError(
        err instanceof Error ? err.message : 'Çalışma bloğu atanamadı.'
      );
    } finally {
      assignBlocksLockRef.current = false;
      setIsAssigningBlocks(false);
    }
  };

  const handleAssignStudyRecipe = async (tpl: TeacherTemplateItem) => {
    if (
      !onAssignStudyBlocks ||
      assignBlocksLockRef.current ||
      isAssigningBlocks ||
      assigningRecipeId ||
      !tpl.recipeBlocks ||
      tpl.recipeBlocks.length === 0
    ) {
      return;
    }
    setBlockFormError(null);
    setBlockFormSuccess(null);
    const targetGroupId = blockGroupId || groups[0]?.grupId;
    if (!targetGroupId) {
      setBlockFormError('Reçete atamak için en az bir sınıf grubu seçin.');
      return;
    }
    const targetStudentUserId =
      blockTargetStudentId === 'all' ? null : Number(blockTargetStudentId);

    assignBlocksLockRef.current = true;
    setAssigningRecipeId(tpl.id);
    try {
      const now = new Date();
      const first = tpl.recipeBlocks[0];
      const [firstHour, firstMin] = first.time.split(':').map((n) => Number(n) || 0);
      const firstCandidate = new Date(now);
      firstCandidate.setDate(firstCandidate.getDate() + Math.max(0, first.dayOffset));
      firstCandidate.setHours(firstHour, firstMin, 0, 0);
      const shiftDays = firstCandidate.getTime() <= now.getTime() ? 1 : 0;

      let totalAssigned = 0;
      for (const blk of tpl.recipeBlocks) {
        const [hh, mm] = blk.time.split(':').map((n) => Number(n) || 0);
        const startDate = new Date(now);
        startDate.setDate(startDate.getDate() + Math.max(0, blk.dayOffset) + shiftDays);
        startDate.setHours(hh, mm, 0, 0);
        totalAssigned += await onAssignStudyBlocks({
          grupId: targetGroupId,
          targetStudentUserId,
          dersAdi: blk.dersAdi,
          konuNotu: blk.konuNotu,
          baslangicZamani: startDate.toISOString(),
          sureDk: blk.sureDk,
          molaDk: 10,
        });
      }

      setBlockFormSuccess(
        targetStudentUserId
          ? `"${tpl.name}" 3 günlük reçetesi (${tpl.recipeBlocks.length} blok) seçili öğrenciye atandı.`
          : `"${tpl.name}" 3 günlük reçetesi (${tpl.recipeBlocks.length} blok · toplam ${totalAssigned} atama) sınıfa tanımlandı.`
      );
    } catch (err) {
      setBlockFormError(
        err instanceof Error ? err.message : '3 günlük çalışma reçetesi atanamadı.'
      );
    } finally {
      assignBlocksLockRef.current = false;
      setAssigningRecipeId(null);
    }
  };

  const handleQuickModalAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAssignStudyBlocks || !studentDetail || quickAssigning) return;
    const targetGrupId = detailGroupId || groups[0]?.grupId;
    if (!targetGrupId) {
      setQuickMsg('Atama için aktif sınıf grubu bulunamadı.');
      return;
    }
    if (!quickDers.trim()) {
      setQuickMsg('Lütfen ders adını girin.');
      return;
    }
    if (!isValidYmdDate(quickDate)) {
      setQuickMsg('Lütfen geçerli bir tarih seçin (YYYY-AA-GG).');
      return;
    }
    const parsedQuickStart = new Date(`${quickDate}T${quickTime}:00`);
    if (Number.isNaN(parsedQuickStart.getTime())) {
      setQuickMsg('Başlangıç tarih ve saati geçersiz.');
      return;
    }
    setQuickAssigning(true);
    setQuickMsg(null);
    try {
      const startIso = parsedQuickStart.toISOString();
      await onAssignStudyBlocks({
        grupId: targetGrupId,
        targetStudentUserId: studentDetail.ogrenciUserId,
        dersAdi: quickDers.trim(),
        konuNotu: quickKonu.trim() || undefined,
        baslangicZamani: startIso,
        sureDk: Math.min(180, Math.max(15, Number(quickSure) || 45)),
        molaDk: 10,
      });
      setQuickKonu('');
      setQuickMsg(`${quickDers.trim()} bloğu ${studentDetail.adSoyad} programına atandı.`);
      if (onFetchStudentDetail) {
        const refreshed = await onFetchStudentDetail(studentDetail.ogrenciUserId);
        if (refreshed) setStudentDetail(refreshed);
      }
    } catch (err) {
      setQuickMsg(err instanceof Error ? err.message : 'Atama yapılamadı.');
    } finally {
      setQuickAssigning(false);
    }
  };

  const selectedBlockGroup =
    groups.find((g) => g.grupId === (blockGroupId || groups[0]?.grupId)) ?? groups[0] ?? null;

  const showTeacherClasses = role === 'ogretmen' && (teacherSection === 'all' || teacherSection === 'classes');
  const showTeacherAssignments = role === 'ogretmen' && (teacherSection === 'all' || teacherSection === 'assignments');
  const showTeacherAnnouncements = role === 'ogretmen' && (teacherSection === 'all' || teacherSection === 'announcements');
  const hasAnyAssignments = groups.some((g) => g.assignments.length > 0);
  const showAnnouncementTool =
    showTeacherAnnouncements &&
    Boolean(onCreateAnnouncement) &&
    (teacherSection === 'all' || !onAssignStudyBlocks || announcementToolTab === 'announcement');
  const showStudyBlockTool =
    showTeacherAnnouncements &&
    Boolean(onAssignStudyBlocks) &&
    (teacherSection === 'all' || !onCreateAnnouncement || announcementToolTab === 'study_block');

  return (
    <div className="space-y-6">
      {/* Üst aksiyon alanı: Öğretmen grup kurar / Öğrenci davet koduyla katılır */}
      {role === 'ogretmen' ? (
        <div className={`grid gap-4 ${showTeacherClasses && showTeacherAssignments ? 'lg:grid-cols-2' : ''}`}>
          {showTeacherClasses && (
            groups.length > 0 && teacherSection === 'classes' && !showCreateGroupForm ? (
              <div className="tc-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Sınıf &amp; Öğrenci Yönetimi ({groups.length} grup)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Mevcut gruplarındaki öğrencilerin detaylarını inceleyebilir veya yeni bir sınıf grubu açabilirsin.
                  </p>
                </div>
                <GlassActionButton
                  type="button"
                  variant="sky"
                  size="md"
                  onClick={() => setShowCreateGroupForm(true)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Yeni Sınıf Grubu
                </GlassActionButton>
              </div>
            ) : (
            <form
              onSubmit={handleCreateGroup}
              noValidate
              className="tc-glass-panel rounded-2xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Yeni Sınıf / Dershane Grubu Oluştur
                </h2>
                {groups.length > 0 && teacherSection === 'classes' && (
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => setShowCreateGroupForm(false)}
                  >
                    Gizle
                  </GlassActionButton>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Oluşturduğun sınıf için otomatik davet kodu üretilir; öğrencilerin bu kodla gruba katılır.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="new-class-group" className="sr-only">
                  Sınıf grubu adı
                </label>
                <input
                  id="new-class-group"
                  type="text"
                  value={newGroupName}
                  aria-invalid={Boolean(groupFormError)}
                  onChange={(e) => {
                    setNewGroupName(e.target.value);
                    if (groupFormError) setGroupFormError(null);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Örn: 12-B Sayısal Deneme Grubu"
                  className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                />
                <GlassActionButton
                  type="submit"
                  variant="sky"
                  size="md"
                  disabled={isCreatingGroup}
                >
                  {isCreatingGroup ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isCreatingGroup ? 'Kuruluyor...' : 'Grup Kur'}
                </GlassActionButton>
              </div>
              {groupFormError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
                >
                  {groupFormError}
                </p>
              )}
            </form>
            )
          )}

          {showTeacherAssignments && (
            hasAnyAssignments && teacherSection === 'assignments' && !showCreateAssignForm ? (
              <div className="tc-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Aktif Ödevler &amp; Teslim Değerlendirme
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Öğrenci teslimlerini aşağıdan puanlayabilir veya yeni bir ödev/test atayabilirsin.
                  </p>
                </div>
                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => setShowCreateAssignForm(true)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Yeni Ödev / Test Ata
                </GlassActionButton>
              </div>
            ) : (
          <form
            onSubmit={handleCreateAssignment}
            noValidate
            className="tc-glass-panel rounded-2xl p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Gruba Test / Ödev Ata
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => setShowTemplateLibrary((prev) => !prev)}
                  aria-expanded={showTemplateLibrary}
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Şablon Kütüphanesi ({templates.filter((t) => t.kind === 'assignment').length})
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => void handleSaveAssignmentTemplate()}
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Şablon Olarak Kaydet
                </GlassActionButton>
                {hasAnyAssignments && teacherSection === 'assignments' && (
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => setShowCreateAssignForm(false)}
                  >
                    Gizle
                  </GlassActionButton>
                )}
              </div>
            </div>

            {showTemplateLibrary && (
              <div
                data-testid="teacher-assignment-template-library"
                className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2.5 dark:border-sky-800/60 dark:bg-sky-950/25"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Kayıtlı Ödev &amp; Zümre Şablonları
                    </p>
                    <span
                      data-testid="teacher-template-cloud-status"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-800 dark:text-sky-300"
                    >
                      <Cloud className="h-3 w-3" aria-hidden="true" />
                      {templates.some((t) => t.syncedToCloud) ? 'Bulut Senkronlu' : 'Yerel + Zümre Hazır'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTemplateLibrary(false)}
                    className="text-[11px] font-medium text-slate-600 hover:underline dark:text-slate-300"
                  >
                    Kapat
                  </button>
                </div>

                {/* Zümre Koduyla İçe Aktar (form içinde form olmaması için div + type="button") */}
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200/80 bg-white/80 p-2 dark:border-[#252d3d] dark:bg-[#0d1017]">
                  <label htmlFor="zumre-import-code-input" className="sr-only">
                    Zümre paylaşım kodu
                  </label>
                  <input
                    id="zumre-import-code-input"
                    type="text"
                    value={zumreImportCode}
                    onChange={(e) => {
                      setZumreImportCode(e.target.value.toUpperCase());
                      if (zumreError) setZumreError(null);
                    }}
                    placeholder="Zümre kodu gir (örn. ZMR-TUREV3)"
                    className="min-w-[180px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                  />
                  <GlassActionButton
                    type="button"
                    variant="sky"
                    size="xs"
                    disabled={zumreBusy}
                    onClick={() => void handleImportZumreTemplate()}
                  >
                    {zumreBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3 w-3" aria-hidden="true" />
                    )}
                    Zümre Koduyla İçe Aktar
                  </GlassActionButton>
                </div>
                {zumreError && (
                  <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
                    {zumreError}
                  </p>
                )}

                {templates.filter((t) => t.kind === 'assignment').length === 0 ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Henüz kayıtlı ödev şablonu yok. Formu doldurup &ldquo;Şablon Olarak Kaydet&rdquo; butonuna tıklayın.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {templates
                      .filter((t) => t.kind === 'assignment')
                      .map((tpl) => (
                        <div
                          key={tpl.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-[#252d3d] dark:bg-[#0d1017]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                {tpl.name}
                              </p>
                              {tpl.shareCode && (
                                <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                                  · {tpl.shareCode}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                              {tpl.description}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <GlassActionButton
                              type="button"
                              variant="sky"
                              size="xs"
                              onClick={() => handleApplyAssignmentTemplate(tpl)}
                            >
                              Uygula
                            </GlassActionButton>
                            <GlassActionButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              disabled={sharingTemplateId === tpl.id}
                              onClick={() => void handleShareZumreTemplate(tpl)}
                            >
                              {sharingTemplateId === tpl.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Share2 className="h-3 w-3" aria-hidden="true" />
                              )}
                              {tpl.shareCode ? 'Kodu Kopyala' : 'Zümre Kodu'}
                            </GlassActionButton>
                            <GlassActionButton
                              type="button"
                              variant="danger"
                              iconOnly
                              size="xs"
                              onClick={() => void handleDeleteAssignmentTemplate(tpl)}
                              aria-label={`"${tpl.name}" şablonunu sil`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </GlassActionButton>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {templateNotice && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-700/50 dark:bg-emerald-950/35 dark:text-emerald-200"
              >
                {templateNotice}
              </p>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Hedef Sınıflar ({selectedAssignGroupIds.length}/{groups.length} seçili — tek tıkla çoklu atama)
                </span>
                {groups.length > 1 && (
                  <button
                    type="button"
                    onClick={handleToggleAllAssignGroups}
                    className="text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-400"
                  >
                    {selectedAssignGroupIds.length === groups.length
                      ? 'Tek Sınıfa Düşür'
                      : 'Tüm Sınıfları Seç'}
                  </button>
                )}
              </div>
              {groups.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ödev atamak için önce bir sınıf grubu oluşturun.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => {
                    const checked = selectedAssignGroupIds.includes(g.grupId);
                    return (
                      <label
                        key={g.grupId}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[34px] ${
                          checked
                            ? 'border-sky-600 bg-sky-50 text-sky-950 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-100'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAssignGroupSelection(g.grupId)}
                          className="h-3.5 w-3.5 rounded accent-sky-700"
                        />
                        <span>{g.grupAdi}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={assignTitle}
                aria-label="Ödev veya test başlığı"
                aria-invalid={Boolean(assignFormError)}
                onChange={(e) => {
                  setAssignTitle(e.target.value);
                  if (assignFormError) setAssignFormError(null);
                  if (localError) setLocalError(null);
                }}
                placeholder="Ödev veya test başlığı"
                className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
              />
            </div>
            <input
              type="text"
              value={assignDesc}
              onChange={(e) => {
                setAssignDesc(e.target.value);
                if (assignFormError) setAssignFormError(null);
              }}
              placeholder="Açıklama (isteğe bağlı, ör. ilk 20 soruyu çözüp fotoğraf yükleyin)"
              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
            />
            {assignFormError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
              >
                {assignFormError}
              </p>
            )}
            {assignSuccessNotice && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-700/50 dark:bg-emerald-950/35 dark:text-emerald-200"
              >
                {assignSuccessNotice}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 min-h-[40px]">
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {assignFile ? assignFile.name : 'PDF / Görsel Ekle'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => readSafeAttachment(e, setAssignFile)}
                    className="sr-only"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="assign-due-date"
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
                  >
                    Son Tarih
                  </label>
                  <input
                    id="assign-due-date"
                    type="date"
                    value={assignDueDate}
                    onChange={(e) => {
                      setAssignDueDate(e.target.value);
                      if (assignFormError) setAssignFormError(null);
                    }}
                    className="min-w-[155px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500 min-h-[40px]"
                  />
                </div>
              </div>
              <GlassActionButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isCreatingAssign || groups.length === 0}
              >
                {isCreatingAssign ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isCreatingAssign
                  ? 'Yayınlanıyor...'
                  : selectedAssignGroupIds.length > 1
                    ? `${selectedAssignGroupIds.length} Sınıfa Yayınla`
                    : 'Ödevi Yayınla'}
              </GlassActionButton>
            </div>
          </form>
            )
          )}

          {showTeacherAnnouncements && teacherSection === 'announcements' && onCreateAnnouncement && onAssignStudyBlocks && (
            <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
              <GlassSegmentedControl<'announcement' | 'study_block'>
                ariaLabel="Duyuru ve çalışma bloğu atama aracı"
                roleMode="tablist"
                value={announcementToolTab}
                onChange={setAnnouncementToolTab}
                options={[
                  { id: 'announcement', label: 'Sınıf Duyurusu Yayınla' },
                  { id: 'study_block', label: 'Çalışma Bloğu Ata' },
                ]}
              />
            </div>
          )}

          {showAnnouncementTool && onCreateAnnouncement && (
            <form
              onSubmit={handleCreateAnnouncement}
              noValidate
              className="tc-glass-panel rounded-2xl p-5 space-y-3 lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  <Megaphone className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  Sınıf Duyurusu &amp; Sınav Hatırlatması Yayınla
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sınıfa kayıtlı tüm öğrencilerin ekranında sabit banner olarak görünür
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  aria-label="Duyuru gönderilecek sınıf grubu"
                  value={annGroupId || groups[0]?.grupId || 0}
                  onChange={(e) => {
                    setAnnGroupId(Number(e.target.value));
                    if (annFormError) setAnnFormError(null);
                  }}
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                >
                  {groups.map((g) => (
                    <option key={g.grupId} value={g.grupId}>
                      {g.grupAdi}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Duyuru önceliği"
                  value={annPriority}
                  onChange={(e) =>
                    setAnnPriority(
                      e.target.value === 'sinav_hatirlatma' ? 'sinav_hatirlatma' : 'normal'
                    )
                  }
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                >
                  <option value="normal">Normal Duyuru</option>
                  <option value="sinav_hatirlatma">Sınav / Deneme Hatırlatması</option>
                </select>
                <input
                  type="text"
                  value={annTitle}
                  aria-invalid={Boolean(annFormError)}
                  onChange={(e) => {
                    setAnnTitle(e.target.value);
                    if (annFormError) setAnnFormError(null);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Duyuru başlığı (ör. Cuma TYT Denemesi)"
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 min-h-[40px]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={annBody}
                  aria-invalid={Boolean(annFormError)}
                  onChange={(e) => {
                    setAnnBody(e.target.value);
                    if (annFormError) setAnnFormError(null);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Öğrencilere iletilecek açıklama veya hazırlık notu..."
                  className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 min-h-[40px]"
                />
                <GlassActionButton
                  type="submit"
                  variant="sky"
                  size="md"
                  disabled={isCreatingAnn || groups.length === 0}
                >
                  {isCreatingAnn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isCreatingAnn ? 'Yayınlanıyor...' : 'Duyuru Yayınla'}
                </GlassActionButton>
              </div>
              {annFormError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
                >
                  {annFormError}
                </p>
              )}
            </form>
          )}

          {showStudyBlockTool && onAssignStudyBlocks && (
            <form
              onSubmit={handleAssignWeeklyBlocks}
              noValidate
              className="tc-glass-panel rounded-2xl p-5 space-y-3 lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  <CalendarPlus className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  Sınıf / Öğrenciye Haftalık Çalışma Bloğu Ata
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Atanan bloklar öğrencinin Programım listesinde &quot;Öğretmen Ataması&quot; etiketiyle görünür
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div>
                  <label
                    htmlFor="assign-block-group"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Sınıf Grubu
                  </label>
                  <select
                    id="assign-block-group"
                    value={blockGroupId || groups[0]?.grupId || 0}
                    onChange={(e) => {
                      setBlockGroupId(Number(e.target.value));
                      setBlockTargetStudentId('all');
                      if (blockFormError) setBlockFormError(null);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[42px]"
                  >
                    {groups.map((g) => (
                      <option key={g.grupId} value={g.grupId}>
                        {g.grupAdi}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-block-student"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Hedef Öğrenci
                  </label>
                  <select
                    id="assign-block-student"
                    value={blockTargetStudentId}
                    onChange={(e) => setBlockTargetStudentId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[42px]"
                  >
                    <option value="all">
                      Sınıftaki Tüm Öğrenciler ({selectedBlockGroup?.uyeler?.length ?? 0})
                    </option>
                    {(selectedBlockGroup?.uyeler ?? []).map((m) => (
                      <option key={m.userId} value={String(m.userId)}>
                        {m.adSoyad}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-block-subject"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Ders Adı
                  </label>
                  <input
                    id="assign-block-subject"
                    type="text"
                    value={blockDersAdi}
                    onChange={(e) => {
                      setBlockDersAdi(e.target.value);
                      if (blockFormError) setBlockFormError(null);
                    }}
                    placeholder="Örn: Matematik"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[42px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assign-block-date"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Tarih
                  </label>
                  <input
                    id="assign-block-date"
                    type="date"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[42px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assign-block-time"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Saat (24s)
                  </label>
                  <TimePicker24h
                    id="assign-block-time"
                    value={blockTime}
                    onChange={setBlockTime}
                  />
                </div>

                <div>
                  <label
                    htmlFor="assign-block-duration"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Süre (dk)
                  </label>
                  <input
                    id="assign-block-duration"
                    type="number"
                    min={15}
                    max={180}
                    step={5}
                    value={blockSureDk}
                    onChange={(e) => setBlockSureDk(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[42px]"
                  />
                </div>
              </div>

              {(() => {
                const clashes = detectAssignmentDateClash(
                  blockDate,
                  readCrossSubjectExams(currentUserKey)
                );
                if (clashes.length === 0) return null;
                const sameDay = clashes.some((c) => c.kind === 'same_day');
                return (
                  <div
                    role="status"
                    data-testid="teacher-assignment-clash-warning"
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      sameDay
                        ? 'border-red-300 bg-red-50/85 text-red-900 dark:border-red-700/60 dark:bg-red-950/35 dark:text-red-200'
                        : 'border-amber-300 bg-amber-50/85 text-amber-900 dark:border-amber-600/50 dark:bg-amber-950/35 dark:text-amber-200'
                    }`}
                  >
                    <strong>Sınav Çakışma Uyarısı:</strong>{' '}
                    {clashes
                      .slice(0, 2)
                      .map((c) =>
                        `${c.item.dersAdi} (${c.item.baslik} · ${c.item.tarih}${
                          c.kind === 'same_day'
                            ? ' — aynı gün'
                            : c.kind === 'previous_day'
                              ? ' — ertesi gün'
                              : ''
                        })`
                      )
                      .join(', ')}
                    . Ağır blokları hafifletmek veya tarihi kaydırmak önerilir.
                  </div>
                );
              })()}

              {(() => {
                const blockCalib = computeWorkloadCalibration({
                  avgPilotWeeklyFocusDk: pilotStats?.ortalamaHaftalikOdakDk,
                  avgCompletionRate: pilotStats?.ortalamaTamamlanmaOrani,
                  proposedDurationDk: blockSureDk,
                });
                const isHigh = blockCalib.level === 'yuksek';
                const isWarn = blockCalib.level === 'sinirda';
                return (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      isHigh
                        ? 'border-red-300 bg-red-50/75 text-red-900 dark:border-red-700/50 dark:bg-red-950/35 dark:text-red-200'
                        : isWarn
                        ? 'border-amber-300 bg-amber-50/75 text-amber-900 dark:border-amber-600/50 dark:bg-amber-950/35 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50/80 text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
                    }`}
                  >
                    <span>
                      <strong className="font-semibold">İş Yükü Kalibrasyonu:</strong>{' '}
                      {blockCalib.message}
                    </span>
                    {blockCalib.level !== 'uygun' &&
                      blockCalib.recommendedDurationDk !== blockSureDk && (
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => setBlockSureDk(blockCalib.recommendedDurationDk)}
                        >
                          Önerilen Süreye Ayarla ({blockCalib.recommendedDurationDk} dk)
                        </GlassActionButton>
                      )}
                  </div>
                );
              })()}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={blockKonuNotu}
                  onChange={(e) => setBlockKonuNotu(e.target.value)}
                  placeholder="Konu veya hedef çalışma notu (Örn: Türev Karma Test 25 soru)..."
                  className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                />
                <GlassActionButton
                  type="submit"
                  variant="sky"
                  size="md"
                  disabled={isAssigningBlocks || assigningRecipeId !== null || groups.length === 0}
                >
                  {isAssigningBlocks ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isAssigningBlocks ? 'Atanıyor...' : 'Çalışma Bloğu Ata'}
                </GlassActionButton>
              </div>

              {(() => {
                const recipeTemplates = templates.filter(
                  (t) => t.kind === 'study_recipe' && t.recipeBlocks && t.recipeBlocks.length > 0
                );
                if (recipeTemplates.length === 0) return null;
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                          3 Günlük Hazır Çalışma Reçeteleri
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Yukarıda seçili sınıf grubuna veya öğrenciye tek tıkla 3 günlük ardışık çalışma bloğu serisi atar.
                        </p>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {recipeTemplates.length} hazır reçete
                      </span>
                    </div>
                    <div className="grid gap-2.5 md:grid-cols-3">
                      {recipeTemplates.map((tpl) => {
                        const isRunning = assigningRecipeId === tpl.id;
                        const totalMin = (tpl.recipeBlocks ?? []).reduce(
                          (acc, b) => acc + b.sureDk,
                          0
                        );
                        return (
                          <div
                            key={tpl.id}
                            className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-[#252d3d] dark:bg-[#0d1017]"
                          >
                            <div className="space-y-1">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {tpl.name}
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                {tpl.description}
                              </p>
                              <ul className="space-y-0.5 pt-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                                {(tpl.recipeBlocks ?? []).map((b, idx) => (
                                  <li key={idx}>
                                    +{b.dayOffset}g · {b.time} · {b.dersAdi} ({b.sureDk} dk)
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <GlassActionButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              disabled={
                                isAssigningBlocks ||
                                assigningRecipeId !== null ||
                                groups.length === 0
                              }
                              onClick={() => void handleAssignStudyRecipe(tpl)}
                            >
                              {isRunning ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                              )}
                              {isRunning
                                ? 'Reçete Atanıyor...'
                                : `3 Günlük Reçeteyi Ata (${totalMin} dk)`}
                            </GlassActionButton>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {blockFormError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
                >
                  {blockFormError}
                </p>
              )}
              {blockFormSuccess && (
                <p
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300"
                >
                  {blockFormSuccess}
                </p>
              )}
            </form>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleJoinGroup}
          noValidate
          className="tc-glass-panel rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Öğretmen Davet Koduyla Sınıf / Dershane Grubuna Katıl
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Öğretmeninin paylaştığı sınıf kodunu girerek ödevleri görebilir, çözümünü gönderebilir ve geri bildirimini takip edebilirsin.
          </p>
          <div className="flex flex-col sm:flex-row max-w-md gap-2">
            <label htmlFor="join-class-code" className="sr-only">
              Sınıf davet kodu
            </label>
            <input
              id="join-class-code"
              type="text"
              value={joinCode}
              aria-invalid={Boolean(joinFormError)}
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                if (joinFormError) setJoinFormError(null);
                if (localError) setLocalError(null);
              }}
              placeholder="Örn: SNF-DEMO11"
              className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
            />
            <GlassActionButton
              type="submit"
              variant="sky"
              size="md"
              disabled={isJoiningGroup}
            >
              {isJoiningGroup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isJoiningGroup ? 'Katılınıyor...' : 'Sınıfa Katıl'}
            </GlassActionButton>
          </div>
          {joinFormError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
            >
              {joinFormError}
            </p>
          )}
        </form>
      )}

      {localError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
        >
          <span>{localError}</span>
          {failedAttachmentRetry && (
            <GlassActionButton
              type="button"
              variant="danger"
              size="xs"
              onClick={() =>
                processAttachmentFile(
                  failedAttachmentRetry.file,
                  failedAttachmentRetry.onLoaded
                )
              }
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Tekrar Dene
            </GlassActionButton>
          )}
        </div>
      )}

      {/* Gruplar ve Ödevler Listesi */}
      {groups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
          Henüz kayıtlı bir sınıf/dershane grubu bulunmuyor.
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((grp) => (
            <section
              key={grp.grupId}
              className="tc-glass-panel rounded-2xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
                <div className="min-w-0 flex-1">
                  {role === 'ogretmen' && editingGroupId === grp.grupId ? (
                    <div className="space-y-2 max-w-md">
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`edit-group-name-${grp.grupId}`} className="sr-only">
                          Sınıf adı düzenle
                        </label>
                        <input
                          id={`edit-group-name-${grp.grupId}`}
                          type="text"
                          value={editingGroupName}
                          onChange={(e) => {
                            setEditingGroupName(e.target.value);
                            if (editingGroupError) setEditingGroupError(null);
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
                        />
                        <GlassActionButton
                          type="button"
                          variant="sky"
                          size="xs"
                          disabled={isUpdatingGroup}
                          onClick={() => void handleSaveGroupEdit(grp.grupId)}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {isUpdatingGroup ? 'Kaydediliyor...' : 'Kaydet'}
                        </GlassActionButton>
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={isUpdatingGroup}
                          onClick={() => {
                            setEditingGroupId(null);
                            setEditingGroupError(null);
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          İptal
                        </GlassActionButton>
                      </div>
                      {editingGroupError && (
                        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                          {editingGroupError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {grp.grupAdi}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Öğretmen: {grp.ogretmenAdSoyad} · {grp.uyeSayisi} üye · Kod:{' '}
                        <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                          {grp.davetKodu}
                        </span>
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <QrInviteButton kind="class" code={grp.davetKodu} />
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(grp.davetKodu).catch(() => undefined);
                      setCopiedCode(grp.davetKodu);
                      window.setTimeout(() => setCopiedCode(null), 1800);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {copiedCode === grp.davetKodu ? 'Kopyalandı' : 'Kodu Kopyala'}
                  </GlassActionButton>

                  {showTeacherClasses && onUpdateGroup && editingGroupId !== grp.grupId && (
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingGroupId(grp.grupId);
                        setEditingGroupName(grp.grupAdi);
                        setEditingGroupError(null);
                      }}
                      aria-label={`${grp.grupAdi} sınıfını düzenle`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Düzenle
                    </GlassActionButton>
                  )}

                  {showTeacherClasses && onDeleteGroup && (
                    <GlassActionButton
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={deletingGroupId === grp.grupId}
                      onClick={() =>
                        setPendingDeleteGroup({
                          grupId: grp.grupId,
                          grupAdi: grp.grupAdi,
                        })
                      }
                      aria-label={`${grp.grupAdi} sınıfını sil`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Sil
                    </GlassActionButton>
                  )}
                </div>
              </div>

              {/* Kayıtlı Öğrenci Listesi (Öğretmen Görünümü: Görüntüleme ve Çıkarma) */}
              {showTeacherClasses && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GlassInteractiveButton
                      contentClassName="relative z-10 inline-flex items-center gap-2"
                      aria-expanded={!collapsedRosterByGroup[grp.grupId]}
                      onClick={() =>
                        setCollapsedRosterByGroup((prev) => ({
                          ...prev,
                          [grp.grupId]: !prev[grp.grupId],
                        }))
                      }
                      className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 hover:text-sky-800 dark:text-slate-200 dark:hover:text-sky-300 min-h-[32px]"
                    >
                      <Users className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                      <span>
                        Kayıtlı Öğrenciler ({grp.uyeler?.length ?? grp.uyeSayisi})
                      </span>
                      {collapsedRosterByGroup[grp.grupId] ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </GlassInteractiveButton>
                  </div>

                  {!collapsedRosterByGroup[grp.grupId] && (
                    <>
                      {(grp.uyeler?.length ?? 0) === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Bu sınıfta henüz kayıtlı öğrenci bulunmuyor.
                        </p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {grp.uyeler?.map((member) => (
                            <div
                              key={member.userId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#11161f]"
                            >
                              {onFetchStudentDetail ? (
                                <GlassInteractiveButton
                                  contentClassName="relative z-10 inline-flex min-w-0 items-center gap-1.5"
                                  onClick={() => void handleOpenStudentDetail(grp.grupId, member.userId)}
                                  className="inline-flex min-w-0 items-center gap-1.5 rounded px-1 text-left font-semibold text-sky-800 hover:text-sky-950 hover:underline dark:text-sky-300 dark:hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[28px]"
                                  aria-label={`${member.adSoyad} öğrenci detayını aç`}
                                >
                                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{member.adSoyad}</span>
                                </GlassInteractiveButton>
                              ) : (
                                <span className="truncate font-medium text-slate-900 dark:text-white">
                                  {member.adSoyad}
                                </span>
                              )}
                              {onRemoveStudentFromGroup && (
                                <GlassActionButton
                                  type="button"
                                  variant="secondary"
                                  size="xs"
                                  disabled={removingMemberUserId === member.userId}
                                  onClick={() =>
                                    setPendingRemoveMember({
                                      grupId: grp.grupId,
                                      grupAdi: grp.grupAdi,
                                      userId: member.userId,
                                      adSoyad: member.adSoyad,
                                    })
                                  }
                                  aria-label={`${member.adSoyad} öğrencisini sınıftan çıkar`}
                                >
                                  <UserMinus className="h-3 w-3" aria-hidden="true" />
                                  Çıkar
                                </GlassActionButton>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Sabit Sınıf Duyuruları */}
              {(role === 'ogrenci' || showTeacherAnnouncements) && (
                (grp.announcements?.length ?? 0) === 0 ? (
                  showTeacherAnnouncements ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Bu grupta henüz yayınlanmış bir sınıf duyurusu bulunmuyor.
                    </p>
                  ) : null
                ) : (
                <div className="space-y-2" aria-label="Sınıf duyuruları">
                  {grp.announcements?.map((ann) => {
                    const isExam = ann.oncelik === 'sinav_hatirlatma';
                    return (
                      <div
                        key={ann.duyuruId}
                        className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                          isExam
                            ? 'border-amber-300 bg-amber-50/80 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100'
                            : 'border-sky-200 bg-sky-50/70 text-sky-950 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-100'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                                isExam
                                  ? 'bg-amber-800 text-white'
                                  : 'bg-sky-800 text-white'
                              }`}
                            >
                              <Megaphone className="h-3 w-3" aria-hidden="true" />
                              {isExam ? 'Sınav Hatırlatması' : 'Sınıf Duyurusu'}
                            </span>
                            <strong className="text-xs font-semibold">{ann.baslik}</strong>
                          </div>
                          <p className="leading-relaxed">{ann.icerik}</p>
                          <p className="font-mono-tabular text-[11px] opacity-80">
                            {ann.yazarAdSoyad} · {formatDateTime24h(ann.createdAt)}
                          </p>
                        </div>
                        {role === 'ogretmen' && onDeleteAnnouncement && (
                          <GlassActionButton
                            type="button"
                            variant="danger"
                            size="xs"
                            disabled={deletingAnnId === ann.duyuruId}
                            onClick={() =>
                              setPendingDeleteAnnouncement({
                                grupId: grp.grupId,
                                duyuruId: ann.duyuruId,
                                baslik: ann.baslik,
                              })
                            }
                            aria-label={`${ann.baslik} duyurusunu sil`}
                          >
                            {deletingAnnId === ann.duyuruId ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            )}
                            Sil
                          </GlassActionButton>
                        )}
                      </div>
                    );
                  })}
                </div>
                )
              )}

              {(role === 'ogrenci' || showTeacherAssignments) && (
                grp.assignments.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Bu gruba henüz ödev/test atanmadı.</p>
                ) : (
                  <div className="space-y-4">
                  {showTeacherAssignments && (grp.uyeler?.length ?? 0) > 0 && (() => {
                    const matrix = buildClassAssignmentMatrix(grp);
                    const reminderNotice = matrixReminderNoticeByGroup[grp.grupId];
                    return (
                      <div
                        data-testid={`assignment-matrix-${grp.grupId}`}
                        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#11161f]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              Sınıf Ödev Teslim Matrisi
                            </h4>
                            <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                              Genel teslim oranı: %{matrix.overallSubmissionPct} ({matrix.totalSubmittedCells}/{matrix.totalPossibleCells} teslim)
                            </p>
                          </div>

                          {matrix.missingCellsCount > 0 && onCreateAnnouncement && (
                            <GlassActionButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              disabled={remindingMatrixGroupId === grp.grupId}
                              onClick={() => {
                                const draft = buildMissingAssignmentReminderDraft(matrix);
                                setRemindingMatrixGroupId(grp.grupId);
                                void onCreateAnnouncement({
                                  grupId: grp.grupId,
                                  baslik: draft.baslik,
                                  icerik: draft.icerik,
                                  oncelik: 'sinav_hatirlatma',
                                })
                                  .then(() => {
                                    setMatrixReminderNoticeByGroup((prev) => ({
                                      ...prev,
                                      [grp.grupId]: `${grp.grupAdi} için eksik ödev hatırlatma duyurusu yayınlandı.`,
                                    }));
                                  })
                                  .catch((err) => {
                                    setLocalError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Eksik ödev hatırlatma duyurusu yayınlanamadı.'
                                    );
                                  })
                                  .finally(() => setRemindingMatrixGroupId(null));
                              }}
                            >
                              {remindingMatrixGroupId === grp.grupId ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Megaphone className="h-3 w-3" aria-hidden="true" />
                              )}
                              Eksik Ödev Hatırlatması Yayınla
                            </GlassActionButton>
                          )}
                        </div>

                        {reminderNotice && (
                          <p
                            role="status"
                            className="text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                          >
                            {reminderNotice}
                          </p>
                        )}

                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-[#1f2633] text-[11px] text-slate-500 dark:text-slate-400">
                                <th className="py-2 pr-3 font-semibold">Öğrenci</th>
                                {matrix.assignments.map((asg) => (
                                  <th key={`mh-${asg.odevId}`} className="px-2 py-2 font-semibold max-w-[160px] truncate">
                                    {asg.baslik}
                                  </th>
                                ))}
                                <th className="py-2 pl-3 text-right font-semibold">Oran</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-[#1f2633]">
                              {matrix.rows.map((row) => (
                                <tr key={`mr-${row.userId}`} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                    {row.adSoyad}
                                  </td>
                                  {row.cells.map((cell) => (
                                    <td key={`mc-${row.userId}-${cell.odevId}`} className="px-2 py-2 font-mono-tabular whitespace-nowrap">
                                      {cell.status === 'graded' ? (
                                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                          Puan: {formatScoreDisplay(cell.scoreText ?? '')}
                                        </span>
                                      ) : cell.status === 'submitted' ? (
                                        <span className="font-semibold text-sky-700 dark:text-sky-300">
                                          Teslim Edildi
                                        </span>
                                      ) : cell.status === 'late' ? (
                                        <span className="font-semibold text-red-700 dark:text-red-400">
                                          Gecikti
                                        </span>
                                      ) : (
                                        <span className="font-medium text-amber-700 dark:text-amber-300">
                                          Bekliyor
                                        </span>
                                      )}
                                    </td>
                                  ))}
                                  <td className="py-2 pl-3 text-right font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                                    %{row.completionPct}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                  {grp.assignments.map((odev) => (
                    <article
                      key={odev.odevId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      {role === 'ogretmen' && editingOdevId === odev.odevId ? (
                        <div className="space-y-2.5 rounded-lg border border-sky-200 bg-white p-3 dark:border-sky-500/35 dark:bg-[#11161f]">
                          <div className="grid gap-2 sm:grid-cols-2">
                            <input
                              type="text"
                              value={editOdevTitle}
                              onChange={(e) => {
                                setEditOdevTitle(e.target.value);
                                if (editOdevError) setEditOdevError(null);
                              }}
                              placeholder="Ödev başlığı"
                              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
                            />
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <label
                                htmlFor={`edit-odev-due-${odev.odevId}`}
                                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
                              >
                                Son Tarih
                              </label>
                              <input
                                id={`edit-odev-due-${odev.odevId}`}
                                type="date"
                                value={editOdevDueDate}
                                onChange={(e) => {
                                  setEditOdevDueDate(e.target.value);
                                  if (editOdevError) setEditOdevError(null);
                                }}
                                className="min-w-[155px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
                              />
                            </div>
                          </div>
                          <input
                            type="text"
                            value={editOdevDesc}
                            onChange={(e) => setEditOdevDesc(e.target.value)}
                            placeholder="Açıklama (isteğe bağlı)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
                          />
                          {editOdevError && (
                            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                              {editOdevError}
                            </p>
                          )}
                          <div className="flex justify-end gap-2">
                            <GlassActionButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              disabled={isUpdatingOdev}
                              onClick={() => {
                                setEditingOdevId(null);
                                setEditOdevError(null);
                              }}
                            >
                              İptal
                            </GlassActionButton>
                            <GlassActionButton
                              type="button"
                              variant="sky"
                              size="xs"
                              disabled={isUpdatingOdev}
                              onClick={() => void handleSaveAssignmentEdit(odev.odevId)}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              {isUpdatingOdev ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                            </GlassActionButton>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{odev.baslik}</h4>
                            {odev.aciklama && (
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{odev.aciklama}</p>
                            )}
                            {odev.dosyaUrl && (
                              <a
                                href={odev.dosyaUrl}
                                download={odev.dosyaAdi || 'odev-ek'}
                                className="mt-1.5 inline-block text-xs font-semibold text-sky-800 hover:underline dark:text-sky-300"
                              >
                                Ek Dosyayı İndir ({odev.dosyaAdi || 'Dosya'})
                              </a>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {odev.sonTarih && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                                <Calendar className="h-3 w-3 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                                Son Tarih: {new Date(odev.sonTarih).toLocaleDateString('tr-TR')}
                              </span>
                            )}
                            {role === 'ogretmen' && onUpdateAssignment && (
                              <GlassActionButton
                                type="button"
                                variant="secondary"
                                size="xs"
                                onClick={() => {
                                  setEditingOdevId(odev.odevId);
                                  setEditOdevTitle(odev.baslik);
                                  setEditOdevDesc(odev.aciklama ?? '');
                                  setEditOdevDueDate(toDateInputValue(odev.sonTarih));
                                  setEditOdevError(null);
                                }}
                                aria-label={`${odev.baslik} ödevini düzenle`}
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Düzenle
                              </GlassActionButton>
                            )}
                            {role === 'ogretmen' && onDeleteAssignment && (
                              <GlassActionButton
                                type="button"
                                variant="danger"
                                size="xs"
                                disabled={deletingOdevId === odev.odevId}
                                onClick={() =>
                                  setPendingDeleteAssignment({
                                    odevId: odev.odevId,
                                    baslik: odev.baslik,
                                  })
                                }
                                aria-label={`${odev.baslik} ödevini sil`}
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Sil
                              </GlassActionButton>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Öğrenci görünümü: interaktif çıkış/telafi testi çözücü veya klasik yanıt gönderme */}
                      {role === 'ogrenci' && (
                        <div className="border-t border-slate-200 pt-3 space-y-2.5 dark:border-[#1f2633]">
                          {odev.structuredQuiz && odev.structuredQuiz.questions.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs dark:border-sky-500/35 dark:bg-sky-950/25">
                              <span className="font-semibold text-sky-900 dark:text-sky-200">
                                <BookCheck className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                                İnteraktif {odev.structuredQuiz.kind === 'exit_ticket' ? 'Çıkış Testi' : 'Telafi Testi'} ·{' '}
                                {odev.structuredQuiz.questions.length} soru · ~{odev.structuredQuiz.estimatedMinutes} dk
                              </span>
                              {!odev.mySubmission && (
                                <GlassActionButton
                                  type="button"
                                  variant="sky"
                                  size="xs"
                                  data-testid={`toggle-interactive-quiz-${odev.odevId}`}
                                  onClick={() =>
                                    setOpenQuizOdevId((prev) => (prev === odev.odevId ? null : odev.odevId))
                                  }
                                >
                                  {openQuizOdevId === odev.odevId ? 'Testi Gizle' : 'İnteraktif Testi Çöz'}
                                </GlassActionButton>
                              )}
                            </div>
                          )}

                          {odev.mySubmission ? (
                            <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2 dark:border-emerald-500/30 dark:bg-[#11161f]">
                              <p className="font-semibold text-emerald-800 dark:text-emerald-400">
                                Gönderdiğin Yanıt
                                {odev.mySubmission.notPuan
                                  ? ` · Not: ${formatScoreDisplay(odev.mySubmission.notPuan)}`
                                  : ' · Öğretmen incelemesi bekleniyor'}
                              </p>
                              {odev.mySubmission.cevapMetni && (
                                <p className="text-slate-700 dark:text-slate-200">{odev.mySubmission.cevapMetni}</p>
                              )}
                              {odev.mySubmission.quizAttempt && odev.structuredQuiz && (
                                <div
                                  data-testid={`student-quiz-result-${odev.odevId}`}
                                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-[#252d3d] dark:bg-[#0d1017]"
                                >
                                  <p className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-white">
                                    İnteraktif Test Karnesi: {odev.mySubmission.quizAttempt.correctCount}/
                                    {odev.mySubmission.quizAttempt.totalQuestions} doğru (%
                                    {odev.mySubmission.quizAttempt.scorePct})
                                  </p>
                                  <div className="space-y-1.5">
                                    {odev.structuredQuiz.questions.map((q, qIdx) => {
                                      const picked = odev.mySubmission?.quizAttempt?.selectedAnswers[qIdx] ?? -1;
                                      const isCorrect = picked === q.correct_index;
                                      return (
                                        <div
                                          key={`res-${odev.odevId}-${qIdx}`}
                                          className={`rounded border px-2.5 py-1.5 text-[11px] ${
                                            isCorrect
                                              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/20 dark:text-emerald-200'
                                              : 'border-amber-200 bg-amber-50/60 text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/20 dark:text-amber-200'
                                          }`}
                                        >
                                          <p className="font-semibold">
                                            S{qIdx + 1}: {q.q} · {isCorrect ? 'Doğru' : `Yanlış (Doğru: ${String.fromCharCode(65 + q.correct_index)})`}
                                          </p>
                                          {q.explanation && <p className="mt-0.5 opacity-90">{q.explanation}</p>}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                              {odev.mySubmission.ogretmenGeriBildirimi && (
                                <p className="mt-1 rounded bg-sky-50 px-2.5 py-1.5 text-sky-950 dark:bg-[#102538] dark:text-sky-200">
                                  Öğretmen Geri Bildirimi: {odev.mySubmission.ogretmenGeriBildirimi}
                                </p>
                              )}
                            </div>
                          ) : (
                            <>
                              {odev.structuredQuiz &&
                                odev.structuredQuiz.questions.length > 0 &&
                                openQuizOdevId === odev.odevId && (() => {
                                  const quiz = odev.structuredQuiz;
                                  const selected = quizAnswersByOdev[odev.odevId] ?? [];
                                  const answeredCount = quiz.questions.filter(
                                    (q, idx) =>
                                      typeof selected[idx] === 'number' &&
                                      selected[idx] >= 0 &&
                                      selected[idx] < q.options.length
                                  ).length;
                                  return (
                                    <div
                                      data-testid={`interactive-quiz-panel-${odev.odevId}`}
                                      className="rounded-xl border border-sky-200 bg-white p-3.5 space-y-3 text-xs dark:border-sky-500/35 dark:bg-[#11161f]"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-semibold text-slate-900 dark:text-white">
                                          {quiz.subject} · {quiz.topicName}
                                        </p>
                                        <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                                          {answeredCount}/{quiz.questions.length} soru yanıtlandı
                                        </span>
                                      </div>

                                      {quiz.studyGuide && (
                                        <p className="rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-[11px] leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-sky-950/20 dark:text-sky-200">
                                          {quiz.studyGuide}
                                        </p>
                                      )}

                                      <div className="space-y-3">
                                        {quiz.questions.map((q, qIdx) => (
                                          <div
                                            key={`q-${odev.odevId}-${qIdx}`}
                                            className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2 dark:border-[#252d3d] dark:bg-[#0d1017]"
                                          >
                                            <p className="font-semibold text-slate-900 dark:text-white">
                                              {qIdx + 1}. {q.q}
                                            </p>
                                            <div className="grid gap-1.5 sm:grid-cols-2">
                                              {q.options.map((opt, optIdx) => {
                                                const active = selected[qIdx] === optIdx;
                                                return (
                                                  <button
                                                    key={`opt-${odev.odevId}-${qIdx}-${optIdx}`}
                                                    type="button"
                                                    onClick={() => {
                                                      setQuizAnswersByOdev((prev) => {
                                                        const arr = [...(prev[odev.odevId] ?? [])];
                                                        arr[qIdx] = optIdx;
                                                        return { ...prev, [odev.odevId]: arr };
                                                      });
                                                      if (quizErrorByOdev[odev.odevId]) {
                                                        setQuizErrorByOdev((prev) => {
                                                          const next = { ...prev };
                                                          delete next[odev.odevId];
                                                          return next;
                                                        });
                                                      }
                                                    }}
                                                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors min-h-[38px] ${
                                                      active
                                                        ? 'border-sky-600 bg-sky-50 font-semibold text-sky-950 dark:border-sky-400 dark:bg-sky-950/50 dark:text-sky-100'
                                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200'
                                                    }`}
                                                  >
                                                    <span className="font-mono-tabular font-bold">
                                                      {String.fromCharCode(65 + optIdx)})
                                                    </span>
                                                    <span>{opt}</span>
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        ))}
                                      </div>

                                      {quizErrorByOdev[odev.odevId] && (
                                        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                                          {quizErrorByOdev[odev.odevId]}
                                        </p>
                                      )}

                                      <div className="flex justify-end">
                                        <GlassActionButton
                                          type="button"
                                          variant="primary"
                                          size="md"
                                          data-testid={`submit-interactive-quiz-${odev.odevId}`}
                                          disabled={submittingOdevId === odev.odevId}
                                          onClick={() => void handleStudentSubmitInteractiveQuiz(odev.odevId, quiz)}
                                        >
                                          {submittingOdevId === odev.odevId ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                          ) : (
                                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                          )}
                                          {submittingOdevId === odev.odevId ? 'Değerlendiriliyor...' : 'Testi Bitir ve Gönder'}
                                        </GlassActionButton>
                                      </div>
                                    </div>
                                  );
                                })()}

                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={answerTextByOdev[odev.odevId] ?? ''}
                                  onChange={(e) => {
                                    setAnswerTextByOdev((prev) => ({
                                      ...prev,
                                      [odev.odevId]: e.target.value,
                                    }));
                                    if (localError) setLocalError(null);
                                  }}
                                  placeholder="Çözüm özetini veya notunu yaz..."
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 min-h-[40px]">
                                    <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    {answerFileByOdev[odev.odevId]?.name || 'Fotoğraf / PDF Yükle'}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,application/pdf"
                                      onChange={(e) =>
                                        readSafeAttachment(e, (file) =>
                                          setAnswerFileByOdev((prev) => ({
                                            ...prev,
                                            [odev.odevId]: file,
                                          }))
                                        )
                                      }
                                      className="sr-only"
                                    />
                                  </label>
                                  <GlassActionButton
                                    type="button"
                                    variant="sky"
                                    size="md"
                                    disabled={submittingOdevId === odev.odevId}
                                    onClick={() => void handleStudentSubmitAssignment(odev.odevId)}
                                  >
                                    {submittingOdevId === odev.odevId ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    {submittingOdevId === odev.odevId ? 'Gönderiliyor...' : 'Yanıtı Gönder'}
                                  </GlassActionButton>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                                  <span>Bu ödev kaç dakika sürdü?</span>
                                  {(() => {
                                    void durationFeedbackTick;
                                    const allFb = readAssignmentDurationFeedback();
                                    const map = allFb[String(odev.odevId)] ?? {};
                                    const savedMin = map[currentUserKey];
                                    const reality = computeAssignmentDurationReality(Object.values(map));
                                    return (
                                      <>
                                        {ASSIGNMENT_DURATION_OPTIONS.map((mins) => {
                                          const selected = savedMin === mins;
                                          return (
                                            <button
                                              key={mins}
                                              type="button"
                                              onClick={() => {
                                                recordAssignmentDurationFeedback(
                                                  odev.odevId,
                                                  currentUserKey,
                                                  mins
                                                );
                                                setLocalError(null);
                                                setDurationFeedbackTick((t) => t + 1);
                                              }}
                                              className={`rounded-md border px-2 py-0.5 font-mono-tabular transition-colors ${
                                                selected
                                                  ? 'border-sky-500 bg-sky-600 text-white'
                                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-300'
                                              }`}
                                            >
                                              {mins} dk
                                            </button>
                                          );
                                        })}
                                        {reality.verdict !== 'empty' && (
                                          <span className="ml-auto font-medium text-sky-700 dark:text-sky-300">
                                            {reality.message}
                                          </span>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      {/* Öğretmen görünümü: gelen öğrenci yanıtlarını puanla ve AI ön değerlendirme */}
                      {role === 'ogretmen' && (
                        <div className="border-t border-slate-200 pt-3 space-y-3 dark:border-[#1f2633]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Öğrenci Teslimleri ({odev.submissions?.length ?? 0})
                              </p>
                              {(() => {
                                const map = readAssignmentDurationFeedback()[String(odev.odevId)] ?? {};
                                const reality = computeAssignmentDurationReality(Object.values(map));
                                if (reality.verdict === 'empty') return null;
                                return (
                                  <span
                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                      reality.verdict === 'heavier'
                                        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200'
                                        : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-950/25 dark:text-sky-200'
                                    }`}
                                  >
                                    Gerçek süre: {reality.message}
                                  </span>
                                );
                              })()}
                            </div>
                            {onAnalyzeAssignment && (odev.submissions?.length ?? 0) > 0 && (
                              <GlassActionButton
                                type="button"
                                variant="sky"
                                size="sm"
                                disabled={analyzingOdevId === odev.odevId}
                                onClick={() =>
                                  void handleAnalyzeAssignment(
                                    odev.odevId,
                                    odev.baslik,
                                    odev.aciklama,
                                    odev.submissions ?? []
                                  )
                                }
                              >
                                {analyzingOdevId === odev.odevId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                {analyzingOdevId === odev.odevId
                                  ? 'Analiz Ediliyor...'
                                  : 'AI Ön Değerlendirme & Zayıf Konu Haritası'}
                              </GlassActionButton>
                            )}
                          </div>

                          {/* #9: Soru Bazlı Yanlış Dağılımı & Çeldirici Analizi -> İkiz Soru Üretimi */}
                          {odev.structuredQuiz && (() => {
                            const distractors = analyzeAssignmentQuestionDistractors(
                              odev.structuredQuiz,
                              odev.submissions ?? []
                            );
                            if (distractors.length === 0) return null;
                            const sorted = [...distractors].sort(
                              (a, b) => b.wrongPct - a.wrongPct || a.questionIndex - b.questionIndex
                            );
                            const quiz = odev.structuredQuiz;
                            return (
                              <div
                                data-testid={`assignment-distractor-analysis-${odev.odevId}`}
                                className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5 text-xs dark:border-amber-500/35 dark:bg-amber-950/20"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-slate-900 dark:text-white">
                                    Soru Bazlı Yanlış Dağılımı &amp; Çeldirici Analizi
                                  </p>
                                  <span className="font-mono-tabular text-[11px] text-amber-900 dark:text-amber-300">
                                    {quiz.questions.length} soru · {distractors[0]?.totalAttempts ?? 0} çözüm
                                  </span>
                                </div>
                                <div className="space-y-2">
                                  {sorted.map((d) => {
                                    const key = `${odev.odevId}:${d.questionIndex}`;
                                    const isLoadingTwin = twinLoadingKey === key;
                                    const twin = twinPreviewByKey[key];
                                    const twinErr = twinErrorByKey[key];
                                    const assignedNotice = twinAssignedNoticeByKey[key];
                                    return (
                                      <div
                                        key={`dist-${key}`}
                                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 dark:border-[#252d3d] dark:bg-[#11161f]"
                                      >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                          <div className="min-w-0 flex-1 space-y-0.5">
                                            <p className="font-semibold text-slate-900 dark:text-white">
                                              S{d.questionIndex + 1}. {d.questionText}
                                            </p>
                                            <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                                              %{d.wrongPct} yanlış ({d.wrongCount}/{d.totalAttempts}) · Doğru: {d.correctOptionLetter}
                                              {d.topWrongOptionLetter
                                                ? ` · En çok seçilen çeldirici: ${d.topWrongOptionLetter}) ${d.topWrongOptionText ?? ''} (${d.topWrongCount} öğrenci · %${d.topWrongPct})`
                                                : ' · Tüm sınıf doğru yanıtladı'}
                                            </p>
                                          </div>
                                          <GlassActionButton
                                            type="button"
                                            variant="secondary"
                                            size="xs"
                                            disabled={isLoadingTwin}
                                            onClick={() =>
                                              void handleGenerateTwinForDistractor(
                                                odev.odevId,
                                                quiz,
                                                d.questionIndex,
                                                d.questionText
                                              )
                                            }
                                          >
                                            {isLoadingTwin ? (
                                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                            ) : (
                                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                                            )}
                                            {isLoadingTwin ? 'Üretiliyor...' : 'Bu Soru İçin İkiz Soru Üret'}
                                          </GlassActionButton>
                                        </div>

                                        {twinErr && (
                                          <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
                                            {twinErr}
                                          </p>
                                        )}

                                        {twin && (
                                          <div
                                            data-testid={`twin-question-preview-${odev.odevId}-${d.questionIndex}`}
                                            className="rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 space-y-2 dark:border-sky-500/35 dark:bg-sky-950/25"
                                          >
                                            <p className="font-semibold text-slate-900 dark:text-white">
                                              İkiz Soru Önizlemesi: {twin.twinQuestion.q}
                                            </p>
                                            <ul className="grid gap-1 sm:grid-cols-2 text-[11px]">
                                              {twin.twinQuestion.options.map((opt: string, oIdx: number) => (
                                                <li
                                                  key={`twin-opt-${oIdx}`}
                                                  className={
                                                    oIdx === twin.twinQuestion.correct_index
                                                      ? 'font-semibold text-emerald-800 dark:text-emerald-300'
                                                      : 'text-slate-700 dark:text-slate-300'
                                                  }
                                                >
                                                  {String.fromCharCode(65 + oIdx)}) {opt}
                                                  {oIdx === twin.twinQuestion.correct_index ? ' (Doğru)' : ''}
                                                </li>
                                              ))}
                                            </ul>
                                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                              Çözüm: {twin.twinQuestion.explanation}
                                            </p>
                                            {assignedNotice && (
                                              <p role="status" className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                                {assignedNotice}
                                              </p>
                                            )}
                                            <div className="flex justify-end">
                                              <GlassActionButton
                                                type="button"
                                                variant="sky"
                                                size="xs"
                                                disabled={twinAssigningKey === key}
                                                onClick={() =>
                                                  void handleAssignTwinQuestionHomework({
                                                    grupId: grp.grupId,
                                                    odevId: odev.odevId,
                                                    odevBaslik: odev.baslik,
                                                    quiz,
                                                    questionIndex: d.questionIndex,
                                                    topWrongLetter: d.topWrongOptionLetter,
                                                    twin,
                                                  })
                                                }
                                              >
                                                {twinAssigningKey === key ? (
                                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                                ) : (
                                                  <Send className="h-3 w-3" aria-hidden="true" />
                                                )}
                                                İkiz Soruyu Sınıfa Ödev Ata
                                              </GlassActionButton>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}

                          {aiReviewByOdev[odev.odevId] && (() => {
                            const review = aiReviewByOdev[odev.odevId];
                            return (
                              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 text-xs dark:border-sky-500/35 dark:bg-[#0d1824]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded bg-sky-800 px-2 py-0.5 font-mono-tabular text-[11px] font-bold tracking-wide text-white">
                                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                                      {review.source === 'ai'
                                        ? `AI Analizi${review.modelUsed ? ` · ${formatModelNameAscii(review.modelUsed)}` : ''}`
                                        : 'Otomatik Ön Analiz'}
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      Sınıf Zayıf Konu Haritası &amp; Taslak Geri Bildirimler
                                    </span>
                                  </div>
                                  <GlassActionButton
                                    type="button"
                                    variant="primary"
                                    size="xs"
                                    onClick={() => {
                                      review.onerilenGeriBildirimler.forEach((item) => {
                                        applyDraftToForm(
                                          item.cevapId,
                                          item.onerilenPuan,
                                          item.taslakGeriBildirim
                                        );
                                      });
                                    }}
                                  >
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Tüm Taslakları Forma Aktar
                                  </GlassActionButton>
                                </div>

                                <p className="leading-relaxed text-slate-700 dark:text-slate-200">
                                  {review.genelOzet}
                                </p>

                                {review.zayifKonular.length > 0 && (
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {review.zayifKonular.map((zk, idx) => (
                                      <div
                                        key={`${zk.konu}-${idx}`}
                                        className="rounded-lg border border-sky-200/80 bg-white p-2.5 dark:border-[#252d3d] dark:bg-[#11161f]"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <strong className="text-slate-900 dark:text-white">
                                            {zk.konu}
                                          </strong>
                                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                            {zk.frekans} öğrenci
                                          </span>
                                        </div>
                                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                          {zk.oneri}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {review.onerilenGeriBildirimler.length > 0 && (
                                  <div className="space-y-2">
                                    {review.onerilenGeriBildirimler.map((fb) => (
                                      <div
                                        key={fb.cevapId}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[#252d3d] dark:bg-[#11161f]"
                                      >
                                        <div className="space-y-0.5 min-w-0">
                                          <p className="font-semibold text-slate-900 dark:text-white">
                                            {fb.ogrenciAdSoyad}{' '}
                                            <span className="ml-1 font-mono-tabular text-sky-800 dark:text-sky-300">
                                              · Taslak Not: {formatScoreDisplay(fb.onerilenPuan)}
                                            </span>
                                          </p>
                                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                            {fb.taslakGeriBildirim}
                                          </p>
                                        </div>
                                        <GlassActionButton
                                          type="button"
                                          variant="secondary"
                                          size="xs"
                                          onClick={() =>
                                            applyDraftToForm(
                                              fb.cevapId,
                                              fb.onerilenPuan,
                                              fb.taslakGeriBildirim
                                            )
                                          }
                                        >
                                          {appliedDraftByCevap[fb.cevapId] && (
                                            <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                          )}
                                          {appliedDraftByCevap[fb.cevapId]
                                            ? 'Forma Aktarıldı'
                                            : 'Taslağı Forma Aktar'}
                                        </GlassActionButton>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {(odev.submissions?.length ?? 0) === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">Henüz teslim gönderilmedi.</p>
                          ) : (
                            <div className="space-y-2">
                              {odev.submissions?.map((sub) => (
                                <div
                                  key={sub.cevapId}
                                  className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2 dark:border-[#1f2633] dark:bg-[#11161f]"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      {sub.ogrenciAdSoyad}
                                    </span>
                                    {sub.notPuan && (
                                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                        Not: {formatScoreDisplay(sub.notPuan)}
                                      </span>
                                    )}
                                  </div>
                                  {sub.cevapMetni && (
                                    <p className="text-slate-700 dark:text-slate-200">{sub.cevapMetni}</p>
                                  )}
                                  {sub.cevapDosyaUrl && (
                                    <a
                                      href={sub.cevapDosyaUrl}
                                      download={sub.cevapDosyaAdi || 'ogrenci-yaniti'}
                                      className="inline-block font-semibold text-sky-800 hover:underline dark:text-sky-300"
                                    >
                                      Öğrenci Ekini İndir ({sub.cevapDosyaAdi || 'Dosya'})
                                    </a>
                                  )}

                                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 pt-1">
                                    <input
                                      type="text"
                                      value={gradeByCevap[sub.cevapId] ?? sub.notPuan ?? ''}
                                      onChange={(e) => {
                                        setGradeByCevap((prev) => ({
                                          ...prev,
                                          [sub.cevapId]: e.target.value,
                                        }));
                                        if (gradeErrorByCevap[sub.cevapId]) {
                                          setGradeErrorByCevap((prev) => {
                                            const next = { ...prev };
                                            delete next[sub.cevapId];
                                            return next;
                                          });
                                        }
                                        if (localError) setLocalError(null);
                                      }}
                                      placeholder="Puan (0-100)"
                                      className="w-full min-w-0 sm:w-36 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                                    />
                                    <input
                                      type="text"
                                      value={
                                        feedbackByCevap[sub.cevapId] ??
                                        sub.ogretmenGeriBildirimi ??
                                        ''
                                      }
                                      onChange={(e) => {
                                        setFeedbackByCevap((prev) => ({
                                          ...prev,
                                          [sub.cevapId]: e.target.value,
                                        }));
                                        if (gradeErrorByCevap[sub.cevapId]) {
                                          setGradeErrorByCevap((prev) => {
                                            const next = { ...prev };
                                            delete next[sub.cevapId];
                                            return next;
                                          });
                                        }
                                        if (localError) setLocalError(null);
                                      }}
                                      placeholder="Geri bildirim notu..."
                                      className="w-full min-w-0 sm:flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                                    />
                                    <GlassActionButton
                                      type="button"
                                      variant="primary"
                                      size="md"
                                      disabled={gradingCevapId === sub.cevapId}
                                      onClick={() =>
                                        void handleTeacherGrade(
                                          sub.cevapId,
                                          sub.notPuan,
                                          sub.ogretmenGeriBildirimi
                                        )
                                      }
                                    >
                                      {gradingCevapId === sub.cevapId && (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                      )}
                                      {gradingCevapId === sub.cevapId ? 'Kaydediliyor...' : 'Kaydet'}
                                    </GlassActionButton>
                                  </div>
                                  {gradeErrorByCevap[sub.cevapId] && (
                                    <p
                                      role="alert"
                                      className="text-[11px] font-medium text-red-700 dark:text-red-400"
                                    >
                                      {gradeErrorByCevap[sub.cevapId]}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                  </div>
                )
              )}
            </section>
          ))}
        </div>
      )}
      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteAnnouncement)}
        title="Sınıf Duyurusunu Sil"
        description={
          pendingDeleteAnnouncement
            ? `"${pendingDeleteAnnouncement.baslik}" duyurusunu sınıf panosundan kalıcı olarak kaldırmak istediğine emin misin?`
            : ''
        }
        confirmLabel="Evet, Duyuruyu Sil"
        isBusy={deletingAnnId !== null}
        onCancel={() => {
          if (deletingAnnId === null) setPendingDeleteAnnouncement(null);
        }}
        onConfirm={() => {
          if (pendingDeleteAnnouncement) {
            void handleDeleteAnnouncement(
              pendingDeleteAnnouncement.grupId,
              pendingDeleteAnnouncement.duyuruId
            );
          }
        }}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteGroup)}
        title="Sınıf Grubunu Sil"
        description={
          pendingDeleteGroup
            ? `"${pendingDeleteGroup.grupAdi}" sınıfını ve içindeki ödev/duyuru kayıtlarını kalıcı olarak silmek istediğine emin misin?`
            : ''
        }
        confirmLabel="Evet, Sınıfı Sil"
        isBusy={deletingGroupId !== null}
        onCancel={() => {
          if (deletingGroupId === null) setPendingDeleteGroup(null);
        }}
        onConfirm={() => {
          if (pendingDeleteGroup) {
            void handleConfirmDeleteGroup(pendingDeleteGroup.grupId);
          }
        }}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(pendingRemoveMember)}
        title="Öğrenciyi Sınıftan Çıkar"
        description={
          pendingRemoveMember
            ? `${pendingRemoveMember.adSoyad} adlı öğrenciyi "${pendingRemoveMember.grupAdi}" grubundan çıkarmak istediğine emin misin?`
            : ''
        }
        confirmLabel="Evet, Çıkar"
        isBusy={removingMemberUserId !== null}
        onCancel={() => {
          if (removingMemberUserId === null) setPendingRemoveMember(null);
        }}
        onConfirm={() => {
          if (pendingRemoveMember) {
            void handleConfirmRemoveMember(
              pendingRemoveMember.grupId,
              pendingRemoveMember.userId
            );
          }
        }}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteAssignment)}
        title="Ödevi Sil"
        description={
          pendingDeleteAssignment
            ? `"${pendingDeleteAssignment.baslik}" ödevini kalıcı olarak silmek istediğine emin misin?`
            : ''
        }
        confirmLabel="Evet, Ödevi Sil"
        isBusy={deletingOdevId !== null}
        onCancel={() => {
          if (deletingOdevId === null) setPendingDeleteAssignment(null);
        }}
        onConfirm={() => {
          if (pendingDeleteAssignment) {
            void handleConfirmDeleteAssignment(pendingDeleteAssignment.odevId);
          }
        }}
      />

      {/* Öğrenci Detay Modalı */}
      {detailModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-detail-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            className="tc-glass-panel max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
                <div>
                  <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                    Öğrenci Detay Görünümü
                  </p>
                  <h2
                    id="student-detail-modal-title"
                    className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-white"
                  >
                    {studentDetail ? studentDetail.adSoyad : 'Öğrenci Bilgisi Yükleniyor'}
                  </h2>
                  {studentDetail && (
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {studentDetail.sinifDuzeyi} · {studentDetail.hedefSinav} · Günlük Hedef:{' '}
                      {studentDetail.gunlukHedefDk} dk
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {studentDetail && (
                    <GlassActionButton
                      type="button"
                      variant={showMeetingBrief ? 'sky' : 'secondary'}
                      size="sm"
                      onClick={() => setShowMeetingBrief((prev) => !prev)}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      {showMeetingBrief ? 'Öğrenci Detayına Dön' : 'Veli Görüşmesi Özeti'}
                    </GlassActionButton>
                  )}
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    iconOnly
                    onClick={() => setDetailModalOpen(false)}
                    aria-label="Öğrenci detay penceresini kapat"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </GlassActionButton>
                </div>
              </div>

              {detailLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-700" aria-hidden="true" />
                  Öğrenci çalışma verileri yükleniyor...
                </div>
              ) : detailError || !studentDetail ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                  {detailError || 'Öğrenci detay kaydı bulunamadı.'}
                </p>
              ) : showMeetingBrief ? (
                (() => {
                  const brief = buildParentMeetingBrief(studentDetail);
                  const handleDownloadBrief = () => {
                    const html = buildParentMeetingBriefHtml(brief);
                    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `veli-gorusme-ozeti-${studentDetail.ogrenciUserId}-${toYmdLocal(new Date())}.html`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  };
                  const handleCopyBrief = async () => {
                    try {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        await navigator.clipboard.writeText(brief.parentMessageDraft);
                        setCopiedBriefDraft(true);
                        window.setTimeout(() => setCopiedBriefDraft(false), 2000);
                      }
                    } catch {
                      // yoksay
                    }
                  };
                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 dark:border-sky-500/35 dark:bg-[#102538]">
                        <div>
                          <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            1 Sayfalık Veli Görüşmesi Özet Kartı
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {brief.studentName} · {brief.gradeAndExam} · {brief.generatedDateLabel}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <GlassActionButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={handleDownloadBrief}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            HTML İndir
                          </GlassActionButton>
                          <GlassActionButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={() => typeof window !== 'undefined' && window.print()}
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Yazdır
                          </GlassActionButton>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Haftalık Odak</p>
                          <p className="mt-1 font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                            {brief.weeklyFocusMin} / {brief.weeklyTargetMin} dk
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamamlanan Blok</p>
                          <p className="mt-1 font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                            {brief.completedBlocksCount}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Bekleyen Blok</p>
                          <p className="mt-1 font-mono-tabular text-base font-bold text-amber-700 dark:text-amber-400">
                            {brief.pendingBlocksCount}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Müfredat</p>
                          <p className="mt-1 font-mono-tabular text-base font-bold text-sky-800 dark:text-sky-300">
                            %{brief.curriculumProgressPct}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="font-semibold text-sky-800 dark:text-sky-300">Deneme Performansı</p>
                          <p className="text-slate-700 dark:text-slate-300">{brief.latestExamSummary}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1 dark:border-[#1f2633] dark:bg-[#11161f]">
                          <p className="font-semibold text-emerald-800 dark:text-emerald-300">Güçlü Yön &amp; İstikrar</p>
                          <p className="text-slate-700 dark:text-slate-300">{brief.strengthNote}</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1.5 dark:border-[#1f2633] dark:bg-[#11161f]">
                        <p className="font-semibold text-amber-800 dark:text-amber-300">Öncelikli Gelişim Alanı &amp; Hata Eğilimi</p>
                        <p className="text-slate-700 dark:text-slate-300">{brief.priorityFocusNote}</p>
                        <p className="text-slate-500 dark:text-slate-400">{brief.mistakeTrendNote}</p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-2 dark:border-[#1f2633] dark:bg-[#11161f]">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Görüşmede Paylaşılacak Evde Destek Önerileri
                        </p>
                        <ul className="list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                          {brief.homeSupportActions.map((act, idx) => (
                            <li key={idx}>{act}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2.5 dark:border-[#1f2633] dark:bg-[#11161f]">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Hazır Veli İletişim Taslağı
                        </p>
                        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                          {brief.parentMessageDraft}
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <GlassActionButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleCopyBrief()}
                          >
                            {copiedBriefDraft ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            ) : (
                              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {copiedBriefDraft ? 'Taslak Kopyalandı' : 'Taslağı Kopyala'}
                          </GlassActionButton>
                          {onPrepareParentMessage && (
                            <GlassActionButton
                              type="button"
                              variant="sky"
                              size="sm"
                              onClick={() => {
                                onPrepareParentMessage({
                                  studentId: studentDetail.ogrenciUserId,
                                  title: `Veli Görüşmesi Özeti · ${studentDetail.adSoyad}`,
                                  body: brief.parentMessageDraft,
                                });
                                setDetailModalOpen(false);
                              }}
                            >
                              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                              Velisine Mesaj Taslağına Aktar
                            </GlassActionButton>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <>
                  {/* 3 KPI */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#11161f]">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Toplam Odak Süresi
                      </p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                        {studentDetail.toplamOdakDakika} dk
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#11161f]">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Tamamlanan Blok
                      </p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                        {studentDetail.tamamlananBlokSayisi}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#11161f]">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Bekleyen Blok
                      </p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-400">
                        {studentDetail.bekleyenBlokSayisi}
                      </p>
                    </div>
                  </div>

                  {/* Deneme ve Yanlış Kutusu Özeti */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs dark:border-[#1f2633] dark:bg-[#11161f]">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Son Deneme Özeti
                      </p>
                      {studentDetail.sonDenemeOzeti ? (
                        <>
                          <p className="font-semibold text-sky-800 dark:text-sky-300">
                            {studentDetail.sonDenemeOzeti.sinavAdi} ({studentDetail.sonDenemeOzeti.sinavTipi}) ·{' '}
                            {studentDetail.sonDenemeOzeti.toplamNet} Net
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            Tarih: {studentDetail.sonDenemeOzeti.tarih}
                            {studentDetail.sonDenemeOzeti.zayifDers
                              ? ` · Öncelikli Ders: ${studentDetail.sonDenemeOzeti.zayifDers}`
                              : ''}
                          </p>
                        </>
                      ) : (
                        <p className="text-slate-500 dark:text-slate-400">
                          Henüz deneme kaydı bulunmuyor.
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs dark:border-[#1f2633] dark:bg-[#11161f]">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Yanlış Kutusu (Aralıklı Tekrar)
                      </p>
                      {studentDetail.yanlisKutusuOzeti ? (
                        <p className="font-mono-tabular text-slate-700 dark:text-slate-300">
                          Toplam: {studentDetail.yanlisKutusuOzeti.toplamKart} kart · Tekrarı Gelen:{' '}
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {studentDetail.yanlisKutusuOzeti.tekrariGelenKart}
                          </span>{' '}
                          · Pekiştirilen: {studentDetail.yanlisKutusuOzeti.pekistirilenKart}
                        </p>
                      ) : (
                        <p className="text-slate-500 dark:text-slate-400">
                          Yanlış kartı kaydı yok.
                        </p>
                      )}
                    </div>
                  </div>

                  {studentDetail.dikkatRontgeniOzeti && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-100">
                      <Activity className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Kişisel Dikkat Röntgeni &amp; Ritim Özeti</p>
                        <p className="mt-0.5 leading-relaxed">{studentDetail.dikkatRontgeniOzeti}</p>
                      </div>
                    </div>
                  )}

                  {/* Müfredat İlerlemesi Özeti */}
                  {studentDetail.mufredatOzeti && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs dark:border-[#1f2633] dark:bg-[#11161f]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                          <GraduationCap className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                          Müfredat İlerlemesi ({studentDetail.mufredatOzeti.trackLabel})
                        </span>
                        <span className="font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                          %{studentDetail.mufredatOzeti.genelYuzde} (
                          {studentDetail.mufredatOzeti.tamamlananKonu}/
                          {studentDetail.mufredatOzeti.toplamKonu})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {studentDetail.mufredatOzeti.dersBazli.map((d) => (
                          <span
                            key={d.dersAdi}
                            className="rounded border border-slate-200 bg-white px-2.5 py-1 font-mono-tabular text-[11px] text-slate-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
                          >
                            {d.dersAdi}: %{d.yuzde}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bu Öğrenciye Hızlı Çalışma Bloğu Ata */}
                  {onAssignStudyBlocks && (
                    <form
                      noValidate
                      onSubmit={handleQuickModalAssign}
                      className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-3 dark:border-sky-500/35 dark:bg-[#0f1b2b]"
                    >
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <CalendarPlus className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                        {studentDetail.adSoyad} İçin Hızlı Çalışma Bloğu Ata
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                        <input
                          type="text"
                          value={quickDers}
                          onChange={(e) => setQuickDers(e.target.value)}
                          placeholder="Ders Adı"
                          aria-label="Hızlı atama ders adı"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                        />
                        <input
                          type="date"
                          value={quickDate}
                          onChange={(e) => setQuickDate(e.target.value)}
                          aria-label="Hızlı atama tarihi"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                        />
                        <TimePicker24h
                          id="quick-detail-time"
                          value={quickTime}
                          onChange={setQuickTime}
                          ariaLabel="Hızlı atama saati"
                          className="!mt-0"
                        />
                        <input
                          type="number"
                          min={15}
                          max={180}
                          step={5}
                          value={quickSure}
                          onChange={(e) => setQuickSure(Number(e.target.value))}
                          aria-label="Hızlı atama süresi dakika"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                        />
                      </div>
                      {(() => {
                        const studentCalib = computeWorkloadCalibration({
                          plannedBlocks: studentDetail.haftalikBloklar,
                          dailyTargetDk: studentDetail.gunlukHedefDk,
                          proposedDurationDk: quickSure,
                        });
                        const isHigh = studentCalib.level === 'yuksek';
                        const isWarn = studentCalib.level === 'sinirda';
                        return (
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                              isHigh
                                ? 'border-red-300 bg-red-50/80 text-red-900 dark:border-red-700/50 dark:bg-red-950/35 dark:text-red-200'
                                : isWarn
                                ? 'border-amber-300 bg-amber-50/80 text-amber-900 dark:border-amber-600/50 dark:bg-amber-950/35 dark:text-amber-200'
                                : 'border-slate-200 bg-white/80 text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
                            }`}
                          >
                            <span>{studentCalib.message}</span>
                            {studentCalib.level !== 'uygun' &&
                              studentCalib.recommendedDurationDk !== quickSure && (
                                <GlassActionButton
                                  type="button"
                                  variant="secondary"
                                  size="xs"
                                  onClick={() => setQuickSure(studentCalib.recommendedDurationDk)}
                                >
                                  Önerilen Süreye Ayarla ({studentCalib.recommendedDurationDk} dk)
                                </GlassActionButton>
                              )}
                          </div>
                        );
                      })()}
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={quickKonu}
                          onChange={(e) => setQuickKonu(e.target.value)}
                          placeholder="Konu notu (ör. Paragraf hız testi 30 soru)"
                          className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                        />
                        <GlassActionButton
                          type="submit"
                          variant="sky"
                          size="md"
                          disabled={quickAssigning}
                        >
                          {quickAssigning ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {quickAssigning ? 'Atanıyor...' : 'Öğrenciye Ata'}
                        </GlassActionButton>
                      </div>
                      {quickMsg && (
                        <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          {quickMsg}
                        </p>
                      )}
                    </form>
                  )}

                  {/* Haftalık Çalışma Blokları Listesi */}
                  <div className="space-y-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Haftalık Çalışma Blokları ({studentDetail.haftalikBloklar.length})
                    </h3>
                    {studentDetail.haftalikBloklar.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Henüz kayıtlı çalışma bloğu yok.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                        {studentDetail.haftalikBloklar.map((blk) => (
                          <div
                            key={blk.blockId}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs dark:bg-[#07090d]"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="text-slate-900 dark:text-white">
                                  {blk.dersAdi}
                                </strong>
                                {blk.kaynak === 'ogretmen' && (
                                  <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-900 dark:bg-sky-900/50 dark:text-sky-200">
                                    Öğretmen Ataması
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                  {formatTime24h(blk.baslangicZamani)} · {blk.sureDk} dk
                                </span>
                              </div>
                              {blk.konuNotu && (
                                <p className="text-slate-600 dark:text-slate-300">
                                  {blk.konuNotu}
                                </p>
                              )}
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                blk.durum === 'tamamlandi'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {blk.durum === 'tamamlandi' && (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {blk.durum === 'tamamlandi' ? 'Tamamlandı' : 'Bekliyor'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
