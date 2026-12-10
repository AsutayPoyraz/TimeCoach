// src/components/ClassGroupsView.tsx
// D4: Sınıf / Dershane Grupları — Öğretmen grup kurar ve ödev/test atar;
// öğrenci kodla katılıp metin/fotoğraf/PDF cevap yükler; öğretmen değerlendirip not ve geri bildirim verir.

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookCheck, Copy, FileUp, Loader2, Megaphone, Plus, Send, Trash2, Users } from 'lucide-react';
import type { ClassGroupSummary, UserRole } from '../types/timecoach';
import { formatDateTime24h } from '../utils/timeFormat';

interface ClassGroupsViewProps {
  role: UserRole;
  groups: ClassGroupSummary[];
  onCreateGroup: (grupAdi: string) => Promise<void>;
  onJoinGroup: (davetKodu: string) => Promise<void>;
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    dosyaUrl?: string | null;
    dosyaAdi?: string | null;
    sonTarih?: string | null;
  }) => Promise<void>;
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
}

export function ClassGroupsView({
  role,
  groups,
  onCreateGroup,
  onJoinGroup,
  onCreateAssignment,
  onSubmitAssignment,
  onGradeSubmission,
  onCreateAnnouncement,
  onDeleteAnnouncement,
}: ClassGroupsViewProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Öğretmen yeni ödev formu
  const [assignGroupId, setAssignGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignFile, setAssignFile] = useState<{ url: string; name: string } | null>(null);

  // Öğretmen yeni sınıf duyurusu formu
  const [annGroupId, setAnnGroupId] = useState<number>(groups[0]?.grupId ?? 0);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'sinav_hatirlatma'>('normal');

  // Öğrenci cevap formu
  const [answerTextByOdev, setAnswerTextByOdev] = useState<Record<number, string>>({});
  const [answerFileByOdev, setAnswerFileByOdev] = useState<
    Record<number, { url: string; name: string }>
  >({});

  // Öğretmen not/geri bildirim formu
  const [gradeByCevap, setGradeByCevap] = useState<Record<number, string>>({});
  const [feedbackByCevap, setFeedbackByCevap] = useState<Record<number, string>>({});

  // Eşzamanlı gönderim kilitleri
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isJoiningGroup, setIsJoiningGroup] = useState(false);
  const [isCreatingAssign, setIsCreatingAssign] = useState(false);
  const [isCreatingAnn, setIsCreatingAnn] = useState(false);
  const [submittingOdevId, setSubmittingOdevId] = useState<number | null>(null);
  const [gradingCevapId, setGradingCevapId] = useState<number | null>(null);
  const [deletingAnnId, setDeletingAnnId] = useState<number | null>(null);

  const createGroupLockRef = useRef(false);
  const joinGroupLockRef = useRef(false);
  const assignLockRef = useRef(false);
  const annLockRef = useRef(false);
  const submitOdevLockRef = useRef(false);
  const gradeLockRef = useRef(false);
  const deleteAnnLockRef = useRef(false);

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
    if (newGroupName.trim().length < 2) {
      setLocalError('Sınıf grubu adı en az 2 karakter olmalıdır.');
      return;
    }
    createGroupLockRef.current = true;
    setIsCreatingGroup(true);
    try {
      await onCreateGroup(newGroupName.trim());
      setNewGroupName('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sınıf grubu oluşturulamadı.');
    } finally {
      createGroupLockRef.current = false;
      setIsCreatingGroup(false);
    }
  };

  const handleJoinGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (joinGroupLockRef.current) return;
    setLocalError(null);
    if (!joinCode.trim()) {
      setLocalError('Lütfen öğretmeninden aldığın sınıf davet kodunu gir.');
      return;
    }
    joinGroupLockRef.current = true;
    setIsJoiningGroup(true);
    try {
      await onJoinGroup(joinCode.trim());
      setJoinCode('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sınıfa katılınamadı.');
    } finally {
      joinGroupLockRef.current = false;
      setIsJoiningGroup(false);
    }
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (assignLockRef.current) return;
    setLocalError(null);
    const targetGroupId = assignGroupId || groups[0]?.grupId;
    if (!targetGroupId || !assignTitle.trim()) {
      setLocalError('Ödev başlığı ve hedef sınıf grubu seçimi zorunludur.');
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
      });
      setAssignTitle('');
      setAssignDesc('');
      setAssignFile(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Ödev atanamadı.');
    } finally {
      assignLockRef.current = false;
      setIsCreatingAssign(false);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!onCreateAnnouncement || annLockRef.current) return;
    setLocalError(null);
    const targetGroupId = annGroupId || groups[0]?.grupId;
    if (!targetGroupId || annTitle.trim().length < 2 || annBody.trim().length < 2) {
      setLocalError('Duyuru başlığı, içeriği ve sınıf grubu seçimi zorunludur.');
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
      setLocalError(err instanceof Error ? err.message : 'Duyuru yayınlanamadı.');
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
    fallbackGrade: string | null | undefined,
    fallbackFeedback: string | null | undefined
  ) => {
    if (gradeLockRef.current) return;
    setLocalError(null);
    const gradeVal = (gradeByCevap[cevapId] ?? fallbackGrade ?? '100').trim();
    if (!gradeVal) {
      setLocalError('Lütfen geçerli bir puan veya değerlendirme notu gir.');
      return;
    }
    gradeLockRef.current = true;
    setGradingCevapId(cevapId);
    try {
      await onGradeSubmission(
        cevapId,
        gradeVal,
        (feedbackByCevap[cevapId] ?? fallbackFeedback ?? 'Ellerine sağlık, güzel ilerleme.').trim()
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Puanlama kaydedilemedi.');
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
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Duyuru silinemedi.');
    } finally {
      deleteAnnLockRef.current = false;
      setDeletingAnnId(null);
    }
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
                onChange={(e) => {
                  setNewGroupName(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Örn: 12-B Sayısal Deneme Grubu"
                className="w-full sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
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
                onChange={(e) => setAssignGroupId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500 min-h-[40px]"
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
                onChange={(e) => {
                  setAssignTitle(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Ödev veya test başlığı"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
              />
            </div>
            <input
              type="text"
              value={assignDesc}
              onChange={(e) => setAssignDesc(e.target.value)}
              placeholder="Açıklama (isteğe bağlı, ör. ilk 20 soruyu çözüp fotoğraf yükleyin)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
            />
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
                  onChange={(e) => setAnnGroupId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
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
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                >
                  <option value="normal">Normal Duyuru</option>
                  <option value="sinav_hatirlatma">Sınav / Deneme Hatırlatması</option>
                </select>
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => {
                    setAnnTitle(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Duyuru başlığı (ör. Cuma TYT Denemesi)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 min-h-[40px]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={annBody}
                  onChange={(e) => {
                    setAnnBody(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Öğrencilere iletilecek açıklama veya hazırlık notu..."
                  className="w-full sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 min-h-[40px]"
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
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                if (localError) setLocalError(null);
              }}
              placeholder="Örn: SNF-DEMO11"
              className="w-full sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {grp.grupAdi}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Öğretmen: {grp.ogretmenAdSoyad} · {grp.uyeSayisi} üye · Kod:{' '}
                    <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                      {grp.davetKodu}
                    </span>
                  </p>
                </div>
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
              </div>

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
                            onClick={() => void handleDeleteAnnouncement(grp.grupId, ann.duyuruId)}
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
                        {odev.sonTarih && (
                          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                            Son Tarih:{' '}
                            {new Date(odev.sonTarih).toLocaleDateString('tr-TR')}
                          </span>
                        )}
                      </div>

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

                      {/* Öğretmen görünümü: gelen öğrenci yanıtlarını puanla */}
                      {role === 'ogretmen' && (
                        <div className="border-t border-slate-200 pt-3 space-y-2 dark:border-[#1f2633]">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Öğrenci Teslimleri ({odev.submissions?.length ?? 0})
                          </p>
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
                                        if (localError) setLocalError(null);
                                      }}
                                      placeholder="Puan (ör. 90/100)"
                                      className="w-full sm:w-28 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                                    />
                                    <input
                                      type="text"
                                      value={
                                        feedbackByCevap[sub.cevapId] ??
                                        sub.ogretmenGeriBildirimi ??
                                        ''
                                      }
                                      onChange={(e) =>
                                        setFeedbackByCevap((prev) => ({
                                          ...prev,
                                          [sub.cevapId]: e.target.value,
                                        }))
                                      }
                                      placeholder="Geri bildirim notu..."
                                      className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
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
    </div>
  );
}
