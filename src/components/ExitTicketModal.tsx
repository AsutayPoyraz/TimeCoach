// src/components/ExitTicketModal.tsx
// Öğretmen "5 Dk Çıkış Testi (Exit Ticket)" modalı:
// Seçilen konu ve sınıf için Gemini AI (veya yerel fallback) ile 3 soruluk hızlı çıkış testi üretir,
// kopyalama ve tek tıkla sınıf ödevi olarak atama sunar.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  BookCheck,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ClassGroupSummary,
  ExitTicketPayload,
  ProofQuizQuestionItem,
  StructuredQuizPayload,
} from '../types/timecoach';
import { callExitTicketAi } from '../lib/v2Service';
import { toYmdLocal } from '../utils/academicFeatures';
import type { RemedialOpenTarget } from './ClassMasteryHeatmap';
import { GlassActionButton } from './GlassMotionControls';

interface ExitTicketModalProps {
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
  onClose: () => void;
}

export function ExitTicketModal({
  isOpen,
  initialTarget,
  classGroups,
  defaultGroupId,
  preferEdge = false,
  onCreateAssignment,
  onClose,
}: ExitTicketModalProps) {
  const [ticket, setTicket] = useState<ExitTicketPayload | null>(null);
  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<ProofQuizQuestionItem[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>(() => {
    if (defaultGroupId && classGroups.some((g) => g.grupId === defaultGroupId)) {
      return [defaultGroupId];
    }
    return classGroups[0] ? [classGroups[0].grupId] : [];
  });
  const [dueDaysOffset, setDueDaysOffset] = useState<1 | 3>(1);

  const [isLoading, setIsLoading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const validIds = new Set(classGroups.map((g) => g.grupId));
    setSelectedGroupIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      if (filtered.length > 0) return filtered;
      if (defaultGroupId && validIds.has(defaultGroupId)) return [defaultGroupId];
      return classGroups[0] ? [classGroups[0].grupId] : [];
    });
  }, [classGroups, defaultGroupId, isOpen]);

  const generateExitTicket = async (target: RemedialOpenTarget) => {
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    setErrorMsg(null);
    setPublishedNotice(null);
    setCopiedNotice(false);
    try {
      const result = await callExitTicketAi({
        subject: target.subject,
        topicId: target.topicId,
        topicName: target.topicName,
        strugglingCount: Math.max(1, target.strugglingStudents.length),
        preferEdge,
      });
      if (seq !== requestSeqRef.current) return;
      setTicket(result);
      setTitle(result.title);
      setQuestions(result.questions);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : '5 dakikalık çıkış testi oluşturulamadı.');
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
    void generateExitTicket(initialTarget);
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

  if (!isOpen || !initialTarget || typeof document === 'undefined') return null;

  const toggleGroupSelection = (grupId: number) => {
    setErrorMsg(null);
    setPublishedNotice(null);
    setSelectedGroupIds((prev) =>
      prev.includes(grupId) ? prev.filter((id) => id !== grupId) : [...prev, grupId]
    );
  };

  const formatExitTicketText = (): string => {
    const formattedQuestions = questions
      .map((item, idx) => {
        const opts = item.options
          .map((opt, optIdx) => `   ${String.fromCharCode(65 + optIdx)}) ${opt}`)
          .join('\n');
        const correctLetter = String.fromCharCode(65 + item.correct_index);
        return `${idx + 1}. ${item.q}\n${opts}\n   [Doğru: ${correctLetter}] ${item.explanation}`;
      })
      .join('\n\n');

    return [
      `${title.trim() || `${initialTarget.topicName} · 5 Dk Çıkış Testi`}`,
      `Ders / Konu: ${initialTarget.subject} · ${initialTarget.topicName} (Tahmini Süre: ${ticket?.estimatedMinutes ?? 5} dk)`,
      '',
      formattedQuestions,
    ].join('\n');
  };

  const handleCopy = async () => {
    setErrorMsg(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(formatExitTicketText());
        setCopiedNotice(true);
        window.setTimeout(() => setCopiedNotice(false), 2200);
      }
    } catch {
      setErrorMsg('Panoya kopyalanamadı. Metni elle seçerek kopyalayabilirsiniz.');
    }
  };

  const handleQuestionTextChange = (index: number, nextQ: string) => {
    setQuestions((prev) => prev.map((item, idx) => (idx === index ? { ...item, q: nextQ } : item)));
  };

  const handleCorrectIndexChange = (qIdx: number, nextCorrectIdx: number) => {
    setQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIdx ? { ...item, correct_index: nextCorrectIdx } : item
      )
    );
  };

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    setErrorMsg(null);
    setPublishedNotice(null);

    const targetGroups = classGroups.filter((g) => selectedGroupIds.includes(g.grupId));
    if (classGroups.length === 0) {
      setErrorMsg('Testi atamak için önce "Sınıflar & Öğrenciler" sekmesinden en az bir sınıf grubu oluşturun.');
      return;
    }
    if (targetGroups.length === 0) {
      setErrorMsg('Lütfen testin atanacağı en az bir sınıf grubunu seçin.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Lütfen çıkış testi başlığını girin.');
      return;
    }

    setIsPublishing(true);
    try {
      const due = new Date();
      due.setDate(due.getDate() + dueDaysOffset);
      const dueStr = toYmdLocal(due);
      const aciklama = formatExitTicketText();
      const structuredQuiz: StructuredQuizPayload = {
        kind: 'exit_ticket',
        subject: initialTarget.subject,
        topicId: initialTarget.topicId,
        topicName: initialTarget.topicName,
        estimatedMinutes: ticket?.estimatedMinutes ?? 5,
        questions,
      };

      for (const grp of targetGroups) {
        await onCreateAssignment({
          grupId: grp.grupId,
          baslik: title.trim(),
          aciklama,
          sonTarih: dueStr,
          structuredQuiz,
        });
      }

      setPublishedNotice(
        targetGroups.length > 1
          ? `"${title.trim()}" 5 dk çıkış testi ${targetGroups.length} sınıfa atandı.`
          : `"${title.trim()}" 5 dk çıkış testi ${targetGroups[0].grupAdi} sınıfına atandı.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Çıkış testi sınıfa atanamadı.');
    } finally {
      setIsPublishing(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-ticket-modal-title"
      onClick={() => !isLoading && !isPublishing && onClose()}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl shadow-2xl"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-[#1f2633]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h2
                  id="exit-ticket-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  5 Dk Çıkış Testi (Exit Ticket)
                </h2>
                {ticket && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                    {ticket.source === 'ai' ? 'AI Üretimi' : 'Hızlı Yerel Şablon'} · ~{ticket.estimatedMinutes} dk
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {initialTarget.subject} · <strong>{initialTarget.topicName}</strong>
                {initialTarget.strugglingStudents.length > 0 &&
                  ` · ${initialTarget.strugglingStudents.length} öğrenci destek eşiği altında`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={isLoading || isPublishing}
                onClick={() => void generateExitTicket(initialTarget)}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Yenile
              </GlassActionButton>
              <GlassActionButton
                type="button"
                variant="secondary"
                iconOnly
                disabled={isPublishing}
                onClick={onClose}
                aria-label="Çıkış testi penceresini kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700 dark:text-sky-400" />
              <span>{initialTarget.topicName} için 3 soruluk 5 dk çıkış testi hazırlanıyor...</span>
            </div>
          ) : (
            <form noValidate onSubmit={handleAssign} className="space-y-4">
              {ticket?.warning && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-600/40 dark:bg-amber-950/35 dark:text-amber-200">
                  {ticket.warning}
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="exit-ticket-title"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Çıkış Testi Başlığı
                  </label>
                  <input
                    id="exit-ticket-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exit-ticket-due"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Teslim Süresi
                  </label>
                  <select
                    id="exit-ticket-due"
                    value={dueDaysOffset}
                    onChange={(e) => setDueDaysOffset(Number(e.target.value) === 3 ? 3 : 1)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[38px]"
                  >
                    <option value={1}>Yarına kadar (1 gün)</option>
                    <option value={3}>3 gün içinde</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Hedef Sınıflar ({selectedGroupIds.length}/{classGroups.length})
                </span>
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
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300'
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

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    3 Soruluk Çıkış Kontrolü (Düzenlenebilir)
                  </h3>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    Tahmini {ticket?.estimatedMinutes ?? 5} dk
                  </span>
                </div>

                {questions.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <input
                      type="text"
                      value={item.q}
                      aria-label={`Çıkış sorusu ${idx + 1}`}
                      onChange={(e) => handleQuestionTextChange(idx, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {item.options.map((opt, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isCorrect = optIdx === item.correct_index;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleCorrectIndexChange(idx, optIdx)}
                            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-[11px] transition ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-600/50 dark:bg-emerald-950/35 dark:text-emerald-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300'
                            }`}
                          >
                            <span className="font-mono-tabular font-bold shrink-0">{letter})</span>
                            <span className="min-w-0 flex-1">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-800 dark:text-slate-200">Açıklama:</strong>{' '}
                      {item.explanation}
                    </p>
                  </div>
                ))}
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-[#1f2633]">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={questions.length === 0}
                  onClick={() => void handleCopy()}
                >
                  {copiedNotice ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedNotice ? 'Panoya Kopyalandı' : 'Soruları Kopyala'}
                </GlassActionButton>

                <div className="flex flex-wrap items-center gap-2">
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
                      ? 'Atanıyor...'
                      : selectedGroupIds.length > 1
                      ? `${selectedGroupIds.length} Sınıfa Çıkış Testi Ata`
                      : 'Seçili Sınıfa Ödev Olarak Ata'}
                  </GlassActionButton>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
