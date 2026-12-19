// src/components/RemedialPackageBuilderModal.tsx
// Öğretmen "Telafi Paketi Üretici" modalı:
// Seçilen konu ve zorlanan öğrenciler için Gemini AI (veya yerel fallback) ile 5 soruluk telafi testi +
// 25 dk konu rehberi üretir, düzenlemeye izin verir ve tek tıkla sınıf ödevi + odak bloğu olarak yayınlar.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookCheck,
  BookmarkPlus,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ClassGroupSummary,
  ProofQuizQuestionItem,
  RemedialPackagePayload,
  StructuredQuizPayload,
  StudyBlock,
} from '../types/timecoach';
import { callRemedialPackageAi } from '../lib/v2Service';
import { toYmdLocal } from '../utils/academicFeatures';
import { pickNextOpenStudySlot } from '../utils/coachingInsights';
import {
  addTeacherTemplate,
  deleteTeacherTemplate,
  loadTeacherTemplates,
  type TeacherTemplateItem,
} from '../utils/teacherTemplates';
import type { RemedialOpenTarget } from './ClassMasteryHeatmap';
import { GlassActionButton } from './GlassMotionControls';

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
    structuredQuiz?: StructuredQuizPayload | null;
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
  const [studyDurationInput, setStudyDurationInput] = useState('25');
  const [questions, setQuestions] = useState<ProofQuizQuestionItem[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>(() => {
    if (defaultGroupId && classGroups.some((g) => g.grupId === defaultGroupId)) {
      return [defaultGroupId];
    }
    return classGroups[0] ? [classGroups[0].grupId] : [];
  });
  const [templates, setTemplates] = useState<TeacherTemplateItem[]>(() => loadTeacherTemplates());
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const scheduledSlotsRef = useRef<StudyBlock[]>([]);

  useEffect(() => {
    const validIds = new Set(classGroups.map((g) => g.grupId));
    setSelectedGroupIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      if (filtered.length > 0) return filtered;
      if (defaultGroupId && validIds.has(defaultGroupId)) return [defaultGroupId];
      return classGroups[0] ? [classGroups[0].grupId] : [];
    });
  }, [classGroups, defaultGroupId, isOpen]);

  const generatePackage = async (target: RemedialOpenTarget) => {
    const seq = ++requestSeqRef.current;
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
      if (seq !== requestSeqRef.current) return;
      setPkg(result);
      setTitle(result.title);
      setStudyGuide(result.studyGuide);
      const clampedDur = Math.max(15, Math.min(60, Math.round(result.studyDurationMin || 25)));
      setStudyDurationMin(clampedDur);
      setStudyDurationInput(String(clampedDur));
      setQuestions(result.questions);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Telafi paketi hazırlanamadı.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!isOpen || !initialTarget) {
      requestSeqRef.current += 1;
      return;
    }
    void generatePackage(initialTarget);
    return () => {
      requestSeqRef.current += 1;
    };
  }, [isOpen, initialTarget?.topicId, initialTarget?.subject]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading && !isPublishing) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, isLoading, isPublishing, onClose]);

  if (!isOpen || !initialTarget) return null;

  const handleQuestionTextChange = (index: number, nextQ: string) => {
    setQuestions((prev) => prev.map((item, idx) => (idx === index ? { ...item, q: nextQ } : item)));
  };

  const handleQuestionOptionChange = (qIdx: number, optIdx: number, nextText: string) => {
    setQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIdx
          ? {
              ...item,
              options: item.options.map((opt, oIdx) => (oIdx === optIdx ? nextText : opt)),
            }
          : item
      )
    );
  };

  const handleCorrectIndexChange = (qIdx: number, nextCorrectIdx: number) => {
    setQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIdx ? { ...item, correct_index: nextCorrectIdx } : item
      )
    );
  };

  const handleExplanationChange = (qIdx: number, nextExplanation: string) => {
    setQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIdx ? { ...item, explanation: nextExplanation } : item
      )
    );
  };

  const resolveClampedDuration = (): number => {
    const parsed = Number(studyDurationInput);
    const clamped = Number.isFinite(parsed)
      ? Math.max(15, Math.min(60, Math.round(parsed)))
      : studyDurationMin;
    setStudyDurationMin(clamped);
    setStudyDurationInput(String(clamped));
    return clamped;
  };

  const remedialTemplates = templates.filter((t) => t.kind === 'remedial');

  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setTemplateNotice(null);
    setErrorMsg(null);
    if (!templateId) return;
    const tpl = remedialTemplates.find((item) => item.id === templateId);
    if (!tpl) return;
    setTitle(tpl.title);
    if (tpl.studyGuide) setStudyGuide(tpl.studyGuide);
    if (typeof tpl.studyDurationMin === 'number') {
      const clampedDur = Math.max(15, Math.min(60, Math.round(tpl.studyDurationMin)));
      setStudyDurationMin(clampedDur);
      setStudyDurationInput(String(clampedDur));
    }
    if (tpl.questions && tpl.questions.length > 0) setQuestions(tpl.questions);
    setTemplateNotice(`"${tpl.name}" şablonu pakete yüklendi.`);
  };

  const handleSaveAsTemplate = () => {
    setErrorMsg(null);
    setTemplateNotice(null);
    if (!title.trim()) {
      setErrorMsg('Şablon kaydetmek için paket başlığı girin.');
      return;
    }
    const clampedDur = resolveClampedDuration();
    const nextList = addTeacherTemplate({
      kind: 'remedial',
      name: title.trim(),
      title: title.trim(),
      description: `${initialTarget.subject} · ${initialTarget.topicName} telafi paketi`,
      subject: initialTarget.subject,
      topicName: initialTarget.topicName,
      studyGuide: studyGuide.trim(),
      studyDurationMin: clampedDur,
      questions,
    });
    setTemplates(nextList);
    if (nextList[0]) setSelectedTemplateId(nextList[0].id);
    setTemplateNotice(`"${title.trim()}" şablon kütüphanesine kaydedildi.`);
  };

  const handleDeleteSelectedTemplate = () => {
    if (!selectedTemplateId) return;
    const removed = remedialTemplates.find((t) => t.id === selectedTemplateId);
    const nextList = deleteTeacherTemplate(selectedTemplateId);
    setTemplates(nextList);
    setSelectedTemplateId('');
    setTemplateNotice(removed ? `"${removed.name}" şablonu silindi.` : 'Şablon silindi.');
  };

  const toggleGroupSelection = (grupId: number) => {
    setErrorMsg(null);
    setPublishedNotice(null);
    setSelectedGroupIds((prev) =>
      prev.includes(grupId) ? prev.filter((id) => id !== grupId) : [...prev, grupId]
    );
  };

  const handleToggleAllGroups = () => {
    setErrorMsg(null);
    setPublishedNotice(null);
    if (selectedGroupIds.length === classGroups.length) {
      setSelectedGroupIds(classGroups[0] ? [classGroups[0].grupId] : []);
    } else {
      setSelectedGroupIds(classGroups.map((g) => g.grupId));
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    setErrorMsg(null);
    setPublishedNotice(null);

    const targetGroups = classGroups.filter((g) => selectedGroupIds.includes(g.grupId));
    if (classGroups.length === 0) {
      setErrorMsg('Yayınlamak için önce "Sınıflar & Öğrenciler" sekmesinden en az bir sınıf grubu oluşturun.');
      return;
    }
    if (targetGroups.length === 0) {
      setErrorMsg('Lütfen yayınlamak için en az bir hedef sınıf grubu seçin.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Lütfen telafi paketi başlığını girin.');
      return;
    }

    const effectiveDurationMin = resolveClampedDuration();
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
        `Çalışma Rehberi (${effectiveDurationMin} dk):`,
        studyGuide.trim(),
        '',
        `Telafi Tarama Soruları (${questions.length} Soru):`,
        formattedQuestions,
      ].join('\n');

      const due = new Date();
      due.setDate(due.getDate() + 3);
      const dueStr = toYmdLocal(due);

      let totalAssignedCount = 0;
      const allocateSlotIso = (targetKey: string): string => {
        const existingForTarget = scheduledSlotsRef.current.filter(
          (b) => b.konuNotu === targetKey
        );
        const slot = pickNextOpenStudySlot({
          existingBlocks: existingForTarget,
          durationDk: effectiveDurationMin,
          dayOffset: 1,
          preferredStartHour: 18,
        });
        const iso = slot.toISOString();
        scheduledSlotsRef.current.push({
          blockId: Date.now() + scheduledSlotsRef.current.length + 1,
          userId: 0,
          dersAdi: initialTarget.subject,
          konuNotu: targetKey,
          baslangicZamani: iso,
          sureDk: effectiveDurationMin,
          molaDk: 5,
          durum: 'bekliyor',
          kaynak: 'ai_oneri',
        });
        return iso;
      };

      const structuredQuiz: StructuredQuizPayload = {
        kind: 'remedial',
        subject: initialTarget.subject,
        topicId: initialTarget.topicId,
        topicName: initialTarget.topicName,
        estimatedMinutes: Math.max(5, Math.min(30, questions.length * 2)),
        studyGuide: studyGuide.trim() || undefined,
        questions,
      };

      for (const targetGroup of targetGroups) {
        await onCreateAssignment({
          grupId: targetGroup.grupId,
          baslik: title.trim(),
          aciklama,
          sonTarih: dueStr,
          structuredQuiz,
        });

        if (onAssignStudyBlocks) {
          const groupMemberIds = new Set((targetGroup.uyeler ?? []).map((u) => u.userId));
          const matchingStruggling = initialTarget.strugglingStudents.filter((s) =>
            groupMemberIds.has(s.userId)
          );

          if (
            matchingStruggling.length > 0 &&
            matchingStruggling.length < (targetGroup.uyeler?.length ?? 999)
          ) {
            for (const st of matchingStruggling) {
              const slotIso = allocateSlotIso(`student-${st.userId}`);
              totalAssignedCount += await onAssignStudyBlocks({
                grupId: targetGroup.grupId,
                targetStudentUserId: st.userId,
                dersAdi: initialTarget.subject,
                konuNotu: `Telafi Bloğu: ${initialTarget.topicName}`,
                baslangicZamani: slotIso,
                sureDk: effectiveDurationMin,
                molaDk: 5,
              });
            }
          } else {
            const slotIso = allocateSlotIso(`group-${targetGroup.grupId}`);
            totalAssignedCount += await onAssignStudyBlocks({
              grupId: targetGroup.grupId,
              dersAdi: initialTarget.subject,
              konuNotu: `Telafi Bloğu: ${initialTarget.topicName}`,
              baslangicZamani: slotIso,
              sureDk: effectiveDurationMin,
              molaDk: 5,
            });
          }
        }
      }

      const blockSummary = onAssignStudyBlocks
        ? ` ve ${totalAssignedCount} öğrenciye ${effectiveDurationMin} dk odak bloğu atandı`
        : '';

      setPublishedNotice(
        targetGroups.length > 1
          ? `"${title.trim()}" paketi ${targetGroups.length} sınıfa (${targetGroups.map((g) => g.grupAdi).join(', ')}) ödev olarak yayınlandı${blockSummary}.`
          : `"${title.trim()}" paketi ${targetGroups[0].grupAdi} sınıfına ödev olarak yayınlandı${blockSummary}.`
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
      <div className="tc-glass-panel max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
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
                  className={`rounded px-2 py-0.5 text-[11px] font-bold ${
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
            <GlassActionButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={isLoading}
              onClick={() => void generatePackage(initialTarget)}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              AI İle Yenile
            </GlassActionButton>
            <GlassActionButton
              type="button"
              variant="secondary"
              iconOnly
              onClick={onClose}
              aria-label="Kapat"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </GlassActionButton>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-sky-700 dark:text-sky-400" />
            <span>5 soruluk telafi paketi ve 25 dakikalık rehber hazırlanıyor...</span>
          </div>
        ) : (
          <form noValidate onSubmit={handlePublish} className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#0b1019]">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="min-w-[200px] flex-1">
                  <label
                    htmlFor="remedial-template-select"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Şablondan Yükle
                  </label>
                  <select
                    id="remedial-template-select"
                    value={selectedTemplateId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[36px]"
                  >
                    <option value="">Kayıtlı telafi şablonu seçin ({remedialTemplates.length})</option>
                    {remedialTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={handleSaveAsTemplate}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Şablon Olarak Kaydet
                  </GlassActionButton>
                  {selectedTemplateId && (
                    <GlassActionButton
                      type="button"
                      variant="danger"
                      size="xs"
                      onClick={handleDeleteSelectedTemplate}
                      aria-label="Seçili şablonu sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Şablonu Sil
                    </GlassActionButton>
                  )}
                </div>
              </div>
              {templateNotice && (
                <p
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-900 dark:border-emerald-700/50 dark:bg-emerald-950/35 dark:text-emerald-200"
                >
                  {templateNotice}
                </p>
              )}
            </div>

            <div className="grid gap-3">
              <div>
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

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hedef Sınıflar (Çoklu Atama · {selectedGroupIds.length}/{classGroups.length})
                  </span>
                  {classGroups.length > 1 && (
                    <button
                      type="button"
                      onClick={handleToggleAllGroups}
                      className="text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-400"
                    >
                      {selectedGroupIds.length === classGroups.length
                        ? 'Tek Sınıfa Düşür'
                        : 'Tümünü Seç'}
                    </button>
                  )}
                </div>
                {classGroups.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Henüz sınıf grubu oluşturulmamış.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {classGroups.map((g) => {
                      const checked = selectedGroupIds.includes(g.grupId);
                      return (
                        <label
                          key={g.grupId}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[34px] ${
                            checked
                              ? 'border-sky-600 bg-sky-50 text-sky-950 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-100'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleGroupSelection(g.grupId)}
                            className="h-3.5 w-3.5 rounded accent-sky-700"
                          />
                          <span>
                            {g.grupAdi} ({g.uyeSayisi} üye)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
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
                  value={studyDurationInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStudyDurationInput(val);
                    const num = Number(val);
                    if (Number.isFinite(num) && num >= 15 && num <= 60) {
                      setStudyDurationMin(Math.round(num));
                    }
                  }}
                  onBlur={() => {
                    resolveClampedDuration();
                  }}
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
                      {item.options.map((opt, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isCorrect = optIdx === item.correct_index;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-600/50 dark:bg-emerald-950/35 dark:text-emerald-200'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`remedial-q-${idx}-correct`}
                              aria-label={`Soru ${idx + 1} doğru şık ${letter}`}
                              checked={isCorrect}
                              onChange={() => handleCorrectIndexChange(idx, optIdx)}
                              className="h-3.5 w-3.5 shrink-0 accent-emerald-600 cursor-pointer"
                            />
                            <span className="font-mono-tabular font-bold shrink-0">{letter})</span>
                            <input
                              type="text"
                              value={opt}
                              aria-label={`Soru ${idx + 1} şık ${letter}`}
                              onChange={(e) =>
                                handleQuestionOptionChange(idx, optIdx, e.target.value)
                              }
                              className="min-w-0 flex-1 bg-transparent text-[11px] focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div>
                      <label className="sr-only" htmlFor={`remedial-exp-${idx}`}>
                        Soru {idx + 1} açıklaması
                      </label>
                      <input
                        id={`remedial-exp-${idx}`}
                        type="text"
                        value={item.explanation}
                        aria-label={`Soru ${idx + 1} açıklaması`}
                        onChange={(e) => handleExplanationChange(idx, e.target.value)}
                        placeholder="Çözüm açıklaması..."
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 focus:border-sky-600 focus:outline-none dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300"
                      />
                    </div>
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
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                onClick={onClose}
              >
                Kapat
              </GlassActionButton>
              <GlassActionButton
                type="submit"
                variant="sky"
                size="md"
                disabled={isPublishing || questions.length === 0}
              >
                {isPublishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isPublishing
                  ? 'Yayınlanıyor...'
                  : selectedGroupIds.length > 1
                    ? `${selectedGroupIds.length} Sınıfa Ödev & Odak Bloğu Yayınla`
                    : 'Sınıf Ödevi & Odak Bloğu Olarak Yayınla'}
              </GlassActionButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
