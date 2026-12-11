// src/components/ClassGroupsView.tsx
// D4: Sınıf / Dershane Grupları — Öğretmen grup kurar ve ödev/test atar;
// öğrenci kodla katılıp metin/fotoğraf/PDF cevap yükler; öğretmen değerlendirip not ve geri bildirim verir.

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileUp,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Send,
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
  UserRole,
} from '../types/timecoach';
import { formatDateTime24h } from '../utils/timeFormat';
import { validateTeacherGradeInput } from '../utils/gradingValidation';
import {
  validateAnnouncementInput,
  validateAssignmentInput,
  validateClassGroupInput,
  validateJoinGroupCodeInput,
} from '../utils/formValidation';
import { toDateInputValue, validateAssignmentDueDate } from '../utils/phase3Features';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface ClassGroupsViewProps {
  role: UserRole;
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
  onAnalyzeAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    submissions: ClassAssignmentSubmission[];
    useAi?: boolean;
  }) => Promise<AssignmentAiReviewResult>;
}

export function ClassGroupsView({
  role,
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
  onAnalyzeAssignment,
}: ClassGroupsViewProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [groupFormError, setGroupFormError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [joinFormError, setJoinFormError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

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

  // Öğretmen yeni ödev formu
  const [assignGroupId, setAssignGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('');
  const [assignFile, setAssignFile] = useState<{ url: string; name: string } | null>(null);
  const [assignFormError, setAssignFormError] = useState<string | null>(null);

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

  const createGroupLockRef = useRef(false);
  const joinGroupLockRef = useRef(false);
  const assignLockRef = useRef(false);
  const annLockRef = useRef(false);
  const submitOdevLockRef = useRef(false);
  const gradeLockRef = useRef(false);
  const deleteAnnLockRef = useRef(false);
  const analyzeLockRef = useRef(false);

  const readSafeAttachment = (
    e: ChangeEvent<HTMLInputElement>,
    onLoaded: (file: { url: string; name: string }) => void
  ) => {
    setLocalError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setLocalError('Dosya boyutu en fazla 1.2 MB olabilir.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onLoaded({ url: String(reader.result || ''), name: file.name });
    };
    reader.readAsDataURL(file);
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

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (assignLockRef.current) return;
    setLocalError(null);
    setAssignFormError(null);
    const targetGroupId = assignGroupId || groups[0]?.grupId;
    const check = validateAssignmentInput({
      grupId: targetGroupId,
      baslik: assignTitle,
    });
    if (!check.ok || !targetGroupId) {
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
      await onCreateAssignment({
        grupId: targetGroupId,
        baslik: assignTitle.trim(),
        aciklama: assignDesc.trim() || undefined,
        dosyaUrl: assignFile?.url ?? null,
        dosyaAdi: assignFile?.name ?? null,
        sonTarih: dueCheck.isoValue,
      });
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

  return (
    <div className="space-y-6">
      {/* Üst aksiyon alanı: Öğretmen grup kurar / Öğrenci davet koduyla katılır */}
      {role === 'ogretmen' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleCreateGroup}
            noValidate
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Yeni Sınıf / Dershane Grubu Oluştur
            </h2>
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
              <button
                type="submit"
                disabled={isCreatingGroup}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60 shrink-0 min-h-[40px]"
              >
                {isCreatingGroup ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isCreatingGroup ? 'Kuruluyor...' : 'Grup Kur'}
              </button>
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

          <form
            onSubmit={handleCreateAssignment}
            noValidate
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Gruba Test / Ödev Ata
            </h2>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <select
                aria-label="Hedef sınıf grubu"
                value={assignGroupId || groups[0]?.grupId || 0}
                onChange={(e) => {
                  setAssignGroupId(Number(e.target.value));
                  if (assignFormError) setAssignFormError(null);
                }}
                className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500 min-h-[40px]"
              >
                {groups.map((g) => (
                  <option key={g.grupId} value={g.grupId}>
                    {g.grupAdi}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={assignTitle}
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
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={assignDesc}
                onChange={(e) => {
                  setAssignDesc(e.target.value);
                  if (assignFormError) setAssignFormError(null);
                }}
                placeholder="Açıklama (isteğe bağlı, ör. ilk 20 soruyu çözüp fotoğraf yükleyin)"
                className="w-full min-w-0 sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
              />
              <div className="flex items-center gap-1.5 min-w-0">
                <label
                  htmlFor="assign-due-date"
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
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
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500 min-h-[40px]"
                />
              </div>
            </div>
            {assignFormError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
              >
                {assignFormError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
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
              <button
                type="submit"
                disabled={isCreatingAssign || groups.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 active:bg-slate-950 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 min-h-[40px]"
              >
                {isCreatingAssign ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isCreatingAssign ? 'Yayınlanıyor...' : 'Ödevi Yayınla'}
              </button>
            </div>
          </form>

          {onCreateAnnouncement && (
            <form
              onSubmit={handleCreateAnnouncement}
              noValidate
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017] lg:col-span-2"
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
                <button
                  type="submit"
                  disabled={isCreatingAnn || groups.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 min-h-[40px] shrink-0"
                >
                  {isCreatingAnn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isCreatingAnn ? 'Yayınlanıyor...' : 'Duyuru Yayınla'}
                </button>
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
        </div>
      ) : (
        <form
          onSubmit={handleJoinGroup}
          noValidate
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]"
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
            <button
              type="submit"
              disabled={isJoiningGroup}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60 shrink-0 min-h-[40px]"
            >
              {isJoiningGroup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isJoiningGroup ? 'Katılınıyor...' : 'Sınıfa Katıl'}
            </button>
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
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
        >
          {localError}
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
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]"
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
                        <button
                          type="button"
                          disabled={isUpdatingGroup}
                          onClick={() => void handleSaveGroupEdit(grp.grupId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60 min-h-[36px]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {isUpdatingGroup ? 'Kaydediliyor...' : 'Kaydet'}
                        </button>
                        <button
                          type="button"
                          disabled={isUpdatingGroup}
                          onClick={() => {
                            setEditingGroupId(null);
                            setEditingGroupError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 min-h-[36px]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          İptal
                        </button>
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
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(grp.davetKodu).catch(() => undefined);
                      setCopiedCode(grp.davetKodu);
                      window.setTimeout(() => setCopiedCode(null), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 min-h-[40px]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {copiedCode === grp.davetKodu ? 'Kopyalandı' : 'Kodu Kopyala'}
                  </button>

                  {role === 'ogretmen' && onUpdateGroup && editingGroupId !== grp.grupId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroupId(grp.grupId);
                        setEditingGroupName(grp.grupAdi);
                        setEditingGroupError(null);
                      }}
                      aria-label={`${grp.grupAdi} sınıfını düzenle`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 min-h-[40px]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Düzenle
                    </button>
                  )}

                  {role === 'ogretmen' && onDeleteGroup && (
                    <button
                      type="button"
                      disabled={deletingGroupId === grp.grupId}
                      onClick={() =>
                        setPendingDeleteGroup({
                          grupId: grp.grupId,
                          grupAdi: grp.grupAdi,
                        })
                      }
                      aria-label={`${grp.grupAdi} sınıfını sil`}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 min-h-[40px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Sil
                    </button>
                  )}
                </div>
              </div>

              {/* Kayıtlı Öğrenci Listesi (Öğretmen Görünümü: Görüntüleme ve Çıkarma) */}
              {role === 'ogretmen' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={!collapsedRosterByGroup[grp.grupId]}
                      onClick={() =>
                        setCollapsedRosterByGroup((prev) => ({
                          ...prev,
                          [grp.grupId]: !prev[grp.grupId],
                        }))
                      }
                      className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-sky-800 dark:text-slate-200 dark:hover:text-sky-300 min-h-[32px]"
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
                    </button>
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
                              <span className="truncate font-medium text-slate-900 dark:text-white">
                                {member.adSoyad}
                              </span>
                              {onRemoveStudentFromGroup && (
                                <button
                                  type="button"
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
                                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50/70 px-2 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 shrink-0 min-h-[28px]"
                                >
                                  <UserMinus className="h-3 w-3" aria-hidden="true" />
                                  Çıkar
                                </button>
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
              {(grp.announcements?.length ?? 0) > 0 && (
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
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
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
                          <button
                            type="button"
                            disabled={deletingAnnId === ann.duyuruId}
                            onClick={() =>
                              setPendingDeleteAnnouncement({
                                grupId: grp.grupId,
                                duyuruId: ann.duyuruId,
                                baslik: ann.baslik,
                              })
                            }
                            aria-label={`${ann.baslik} duyurusunu sil`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-200 disabled:opacity-60 min-h-[40px]"
                          >
                            {deletingAnnId === ann.duyuruId ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            )}
                            Sil
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {grp.assignments.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">Bu gruba henüz ödev/test atanmadı.</p>
              ) : (
                <div className="space-y-4">
                  {grp.assignments.map((odev) => (
                    <article
                      key={odev.odevId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      {role === 'ogretmen' && editingOdevId === odev.odevId ? (
                        <div className="space-y-2.5 rounded-lg border border-sky-200 bg-white p-3 dark:border-sky-500/35 dark:bg-[#11161f]">
                          <div className="grid gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              value={editOdevTitle}
                              onChange={(e) => {
                                setEditOdevTitle(e.target.value);
                                if (editOdevError) setEditOdevError(null);
                              }}
                              placeholder="Ödev başlığı"
                              className="w-full min-w-0 sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
                            />
                            <div className="flex items-center gap-1.5">
                              <label
                                htmlFor={`edit-odev-due-${odev.odevId}`}
                                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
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
                                className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[36px]"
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
                            <button
                              type="button"
                              disabled={isUpdatingOdev}
                              onClick={() => {
                                setEditingOdevId(null);
                                setEditOdevError(null);
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 min-h-[36px]"
                            >
                              İptal
                            </button>
                            <button
                              type="button"
                              disabled={isUpdatingOdev}
                              onClick={() => void handleSaveAssignmentEdit(odev.odevId)}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60 min-h-[36px]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              {isUpdatingOdev ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                            </button>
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
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOdevId(odev.odevId);
                                  setEditOdevTitle(odev.baslik);
                                  setEditOdevDesc(odev.aciklama ?? '');
                                  setEditOdevDueDate(toDateInputValue(odev.sonTarih));
                                  setEditOdevError(null);
                                }}
                                aria-label={`${odev.baslik} ödevini düzenle`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 min-h-[32px]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Düzenle
                              </button>
                            )}
                            {role === 'ogretmen' && onDeleteAssignment && (
                              <button
                                type="button"
                                disabled={deletingOdevId === odev.odevId}
                                onClick={() =>
                                  setPendingDeleteAssignment({
                                    odevId: odev.odevId,
                                    baslik: odev.baslik,
                                  })
                                }
                                aria-label={`${odev.baslik} ödevini sil`}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 min-h-[32px]"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Sil
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Öğrenci görünümü: kendi yanıtını gönder veya puanını gör */}
                      {role === 'ogrenci' && (
                        <div className="border-t border-slate-200 pt-3 space-y-2 dark:border-[#1f2633]">
                          {odev.mySubmission ? (
                            <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-1 dark:border-emerald-500/30 dark:bg-[#11161f]">
                              <p className="font-semibold text-emerald-800 dark:text-emerald-400">
                                Gönderdiğin Yanıt
                                {odev.mySubmission.notPuan
                                  ? ` · Not/Puan: ${odev.mySubmission.notPuan}`
                                  : ' · Öğretmen incelemesi bekleniyor'}
                              </p>
                              {odev.mySubmission.cevapMetni && (
                                <p className="text-slate-700 dark:text-slate-200">{odev.mySubmission.cevapMetni}</p>
                              )}
                              {odev.mySubmission.ogretmenGeriBildirimi && (
                                <p className="mt-1 rounded bg-sky-50 px-2.5 py-1.5 text-sky-950 dark:bg-[#102538] dark:text-sky-200">
                                  Öğretmen Geri Bildirimi: {odev.mySubmission.ogretmenGeriBildirimi}
                                </p>
                              )}
                            </div>
                          ) : (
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
                                <button
                                  type="button"
                                  disabled={submittingOdevId === odev.odevId}
                                  onClick={() => void handleStudentSubmitAssignment(odev.odevId)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 disabled:opacity-60 min-h-[40px]"
                                >
                                  {submittingOdevId === odev.odevId ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  {submittingOdevId === odev.odevId ? 'Gönderiliyor...' : 'Yanıtı Gönder'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Öğretmen görünümü: gelen öğrenci yanıtlarını puanla ve AI ön değerlendirme */}
                      {role === 'ogretmen' && (
                        <div className="border-t border-slate-200 pt-3 space-y-3 dark:border-[#1f2633]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Öğrenci Teslimleri ({odev.submissions?.length ?? 0})
                            </p>
                            {onAnalyzeAssignment && (odev.submissions?.length ?? 0) > 0 && (
                              <button
                                type="button"
                                disabled={analyzingOdevId === odev.odevId}
                                onClick={() =>
                                  void handleAnalyzeAssignment(
                                    odev.odevId,
                                    odev.baslik,
                                    odev.aciklama,
                                    odev.submissions ?? []
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-200 dark:hover:bg-sky-900/50 disabled:opacity-60 min-h-[36px]"
                              >
                                {analyzingOdevId === odev.odevId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                {analyzingOdevId === odev.odevId
                                  ? 'Analiz Ediliyor...'
                                  : 'AI Ön Değerlendirme & Zayıf Konu Haritası'}
                              </button>
                            )}
                          </div>

                          {aiReviewByOdev[odev.odevId] && (() => {
                            const review = aiReviewByOdev[odev.odevId];
                            return (
                              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 text-xs dark:border-sky-500/35 dark:bg-[#0d1824]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded bg-sky-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                                      {review.source === 'ai'
                                        ? `AI Analizi${review.modelUsed ? ` · ${review.modelUsed}` : ''}`
                                        : 'Otomatik Ön Analiz'}
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      Sınıf Zayıf Konu Haritası &amp; Taslak Geri Bildirimler
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      review.onerilenGeriBildirimler.forEach((item) => {
                                        applyDraftToForm(
                                          item.cevapId,
                                          item.onerilenPuan,
                                          item.taslakGeriBildirim
                                        );
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-sky-700 dark:hover:bg-sky-600 min-h-[32px]"
                                  >
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Tüm Taslakları Forma Aktar
                                  </button>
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
                                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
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
                                              · Taslak Puan: {fb.onerilenPuan}
                                            </span>
                                          </p>
                                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                            {fb.taslakGeriBildirim}
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            applyDraftToForm(
                                              fb.cevapId,
                                              fb.onerilenPuan,
                                              fb.taslakGeriBildirim
                                            )
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-200 shrink-0 min-h-[34px]"
                                        >
                                          {appliedDraftByCevap[fb.cevapId] && (
                                            <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                          )}
                                          {appliedDraftByCevap[fb.cevapId]
                                            ? 'Forma Aktarıldı'
                                            : 'Taslağı Forma Aktar'}
                                        </button>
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
                                        Not: {sub.notPuan}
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
                                    <button
                                      type="button"
                                      disabled={gradingCevapId === sub.cevapId}
                                      onClick={() =>
                                        void handleTeacherGrade(
                                          sub.cevapId,
                                          sub.notPuan,
                                          sub.ogretmenGeriBildirimi
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-950 active:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 dark:focus-visible:ring-sky-400 disabled:opacity-60 min-h-[40px]"
                                    >
                                      {gradingCevapId === sub.cevapId && (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                      )}
                                      {gradingCevapId === sub.cevapId ? 'Kaydediliyor...' : 'Kaydet'}
                                    </button>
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
    </div>
  );
}
