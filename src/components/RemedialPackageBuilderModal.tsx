// src/components/RemedialPackageBuilderModal.tsx
// Öğretmen "Telafi Paketi Üretici" modalı:
// Seçilen konu ve zorlanan öğrenciler için Gemini AI (veya yerel fallback) ile 5 soruluk telafi testi +
// 25 dk konu rehberi üretir, düzenlemeye izin verir ve tek tıkla sınıf ödevi + odak bloğu olarak yayınlar.

import { useEffect, useState, type FormEvent } from 'react';
import {
  BookCheck,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ClassGroupSummary,
  ProofQuizQuestionItem,
  RemedialPackagePayload,
} from '../types/timecoach';
import { callRemedialPackageAi } from '../lib/v2Service';
import type { RemedialOpenTarget } from './ClassMasteryHeatmap';

interface RemedialPackageBuilderModalProps {
  isOpen: boolean;
  initialTarget: RemedialOpenTarget | null;
  classGroups: ClassGroupSummary[];
  defaultGroupId?: number;
  preferEdge?: boolean;
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    dosyaUrl?: string | null;
    dosyaAdi?: string | null;
    sonTarih?: string | null;
  }) => Promise<void>;
  onAssignStudyBlocks?: (params: {
    grupId: number;
    targetStudentUserId?: number | null;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }) => Promise<number>;
  onClose: () => void;
}

export function RemedialPackageBuilderModal({
  isOpen,
  initialTarget,
  classGroups,
  defaultGroupId,
  preferEdge = false,
  onCreateAssignment,
  onAssignStudyBlocks,
  onClose,
}: RemedialPackageBuilderModalProps) {
  const [pkg, setPkg] = useState<RemedialPackagePayload | null>(null);
  const [title, setTitle] = useState('');
  const [studyGuide, setStudyGuide] = useState('');
  const [studyDurationMin, setStudyDurationMin] = useState(25);
  const [questions, setQuestions] = useState<ProofQuizQuestionItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number>(() => {
    if (defaultGroupId && classGroups.some((g) => g.grupId === defaultGroupId)) {
      return defaultGroupId;
    }
    return classGroups[0]?.grupId ?? 0;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (defaultGroupId && classGroups.some((g) => g.grupId === defaultGroupId)) {
      setSelectedGroupId(defaultGroupId);
    } else if (classGroups.length > 0 && !classGroups.some((g) => g.grupId === selectedGroupId)) {
      setSelectedGroupId(classGroups[0].grupId);
    }
  }, [classGroups, defaultGroupId, selectedGroupId]);

  const generatePackage = async (target: RemedialOpenTarget) => {
    setIsLoading(true);
    setErrorMsg(null);
    setPublishedNotice(null);
    try {
      const result = await callRemedialPackageAi({
        subject: target.subject,
        topicId: target.topicId,
        topicName: target.topicName,
        strugglingCount: Math.max(1, target.strugglingStudents.length),
        preferEdge,
      });
      setPkg(result);
      setTitle(result.title);
      setStudyGuide(result.studyGuide);
      setStudyDurationMin(result.studyDurationMin);
      setQuestions(result.questions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Telafi paketi hazırlanamadı.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !initialTarget) return;
    void generatePackage(initialTarget);
  }, [isOpen, initialTarget?.topicId, initialTarget?.subject]);

  if (!isOpen || !initialTarget) return null;

  const handleQuestionTextChange = (index: number, nextQ: string) => {
    setQuestions((prev) => prev.map((item, idx) => (idx === index ? { ...item, q: nextQ } : item)));
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    setErrorMsg(null);
    setPublishedNotice(null);

    const targetGroup = classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0];
    if (!targetGroup) {
      setErrorMsg('Yayınlamak için önce "Sınıflar & Öğrenciler" sekmesinden en az bir sınıf grubu oluşturun.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Lütfen telafi paketi başlığını girin.');
      return;
    }

    setIsPublishing(true);
    try {
      const targetNames =
        initialTarget.strugglingStudents.length > 0
          ? initialTarget.strugglingStudents.map((s) => s.adSoyad).join(', ')
          : 'Tüm Sınıf';

      const formattedQuestions = questions
        .map((item, idx) => {
          const opts = item.options
            .map((opt, optIdx) => `   ${String.fromCharCode(65 + optIdx)}) ${opt}`)
            .join('\n');
          const correctLetter = String.fromCharCode(65 + item.correct_index);
          return `${idx + 1}. ${item.q}\n${opts}\n   [Doğru: ${correctLetter}] ${item.explanation}`;
        })
        .join('\n\n');

      const aciklama = [
        `Konu: ${initialTarget.subject} · ${initialTarget.topicName}`,
        `Öncelikli Öğrenciler: ${targetNames}`,
        '',
        `Çalışma Rehberi (${studyDurationMin} dk):`,
        studyGuide.trim(),
        '',
        `Telafi Tarama Soruları (${questions.length} Soru):`,
        formattedQuestions,
      ].join('\n');

      const due = new Date();
      due.setDate(due.getDate() + 3);

      await onCreateAssignment({
        grupId: targetGroup.grupId,
        baslik: title.trim(),
        aciklama,
        sonTarih: due.toISOString().slice(0, 10),
      });

      let blockSummary = '';
      if (onAssignStudyBlocks) {
        const blockStart = new Date();
        blockStart.setDate(blockStart.getDate() + 1);
        blockStart.setHours(18, 0, 0, 0);

        const groupMemberIds = new Set((targetGroup.uyeler ?? []).map((u) => u.userId));
        const matchingStruggling = initialTarget.strugglingStudents.filter((s) =>
          groupMemberIds.has(s.userId)
        );

        let assignedCount = 0;
        if (matchingStruggling.length > 0 && matchingStruggling.length < (targetGroup.uyeler?.length ?? 999)) {
          for (const st of matchingStruggling) {
            assignedCount += await onAssignStudyBlocks({
              grupId: targetGroup.grupId,
              targetStudentUserId: st.userId,
              dersAdi: initialTarget.subject,
              konuNotu: `Telafi Bloğu: ${initialTarget.topicName}`,
              baslangicZamani: blockStart.toISOString(),
              sureDk: studyDurationMin,
              molaDk: 5,
            });
          }
        } else {
          assignedCount = await onAssignStudyBlocks({
            grupId: targetGroup.grupId,
            dersAdi: initialTarget.subject,
            konuNotu: `Telafi Bloğu: ${initialTarget.topicName}`,
            baslangicZamani: blockStart.toISOString(),
            sureDk: studyDurationMin,
            molaDk: 5,
          });
        }
        blockSummary = ` ve ${assignedCount} öğrenciye ${studyDurationMin} dk odak bloğu atandı`;
      }

      setPublishedNotice(
        `"${title.trim()}" paketi ${targetGroup.grupAdi} sınıfına ödev olarak yayınlandı${blockSummary}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Telafi paketi yayınlanamadı.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="remedial-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[#252d3d] dark:bg-[#0d1017]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-[#1f2633]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <h2
                id="remedial-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Telafi Paketi Üretici
              </h2>
              {pkg && (
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    pkg.source === 'ai'
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                  }`}
                >
                  {pkg.source === 'ai' ? 'Gemini AI Üretimi' : 'Yerel Kural Fallback'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {initialTarget.subject} · <strong>{initialTarget.topicName}</strong>{' '}
              {initialTarget.strugglingStudents.length > 0 &&
                `(${initialTarget.strugglingStudents.length} öğrenci: ${initialTarget.strugglingStudents
                  .map((s) => s.adSoyad)
                  .join(', ')})`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void generatePackage(initialTarget)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              AI İle Yenile
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1a2232] dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-sky-700 dark:text-sky-400" />
            <span>5 soruluk telafi paketi ve 25 dakikalık rehber hazırlanıyor...</span>
          </div>
        ) : (
          <form noValidate onSubmit={handlePublish} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="remedial-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Paket / Ödev Başlığı
                </label>
                <input
                  id="remedial-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[38px]"
                />
              </div>

              <div>
                <label
                  htmlFor="remedial-group"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Hedef Sınıf Grubu
                </label>
                <select
                  id="remedial-group"
                  value={selectedGroupId || ''}
                  onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[38px]"
                >
                  {classGroups.length === 0 ? (
                    <option value="">Sınıf grubu yok</option>
                  ) : (
                    classGroups.map((g) => (
                      <option key={g.grupId} value={g.grupId}>
                        {g.grupAdi} ({g.uyeSayisi} üye)
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <label
                  htmlFor="remedial-guide"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  25 Dk Çalışma Rehberi
                </label>
                <textarea
                  id="remedial-guide"
                  rows={2}
                  value={studyGuide}
                  onChange={(e) => setStudyGuide(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="remedial-duration"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Blok Süresi (dk)
                </label>
                <input
                  id="remedial-duration"
                  type="number"
                  min={15}
                  max={60}
                  value={studyDurationMin}
                  onChange={(e) => setStudyDurationMin(Number(e.target.value) || 25)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[38px]"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Tarama Soruları ({questions.length} Soru — Düzenlenebilir)
              </h3>
              <div className="space-y-2.5">
                {questions.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <input
                      type="text"
                      value={item.q}
                      aria-label={`Soru ${idx + 1}`}
                      onChange={(e) => handleQuestionTextChange(idx, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {item.options.map((opt, optIdx) => (
                        <div
                          key={optIdx}
                          className={`rounded-md border px-2.5 py-1 text-[11px] ${
                            optIdx === item.correct_index
                              ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-600/50 dark:bg-emerald-950/35 dark:text-emerald-200'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300'
                          }`}
                        >
                          {String.fromCharCode(65 + optIdx)}) {opt}
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Açıklama: {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
                {errorMsg}
              </p>
            )}
            {publishedNotice && (
              <p
                role="status"
                className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-600/40 dark:bg-emerald-950/35 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {publishedNotice}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#1f2633]">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200"
              >
                Kapat
              </button>
              <button
                type="submit"
                disabled={isPublishing || questions.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
              >
                {isPublishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isPublishing
                  ? 'Yayınlanıyor...'
                  : 'Sınıf Ödevi & Odak Bloğu Olarak Yayınla'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
