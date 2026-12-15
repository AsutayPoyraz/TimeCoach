// src/components/ExamScheduleScannerModal.tsx
// Özellik 1: Sınav Takvimi & Müfredat PDF/Foto Tarayıcı (idle -> uploading -> parsing -> review -> committed)
// Düşük güvenli (<0.8 veya needsReview) satırları sarı vurgular, düzenlemeye izin verir ve T-7 / T-3 / T-1
// hazırlık bloklarını haftalık programa otomatik dağıtır.

import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ExamCalendarEvent, ParsedExamScheduleItem } from '../types/timecoach';
import { callExamScannerAi, uploadExamScheduleToStorage } from '../lib/v2Service';
import { addDaysYmd, isValidYmdDate, toYmdLocal } from '../utils/academicFeatures';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

type ScannerStage = 'idle' | 'uploading' | 'parsing' | 'review' | 'committed';

interface ExamScheduleScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  preferEdge?: boolean;
  onCommitExams: (params: {
    examEvents: Array<Omit<ExamCalendarEvent, 'id'>>;
    prepBlocks: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }>;
  }) => Promise<void>;
}

export function ExamScheduleScannerModal({
  isOpen,
  onClose,
  preferEdge = false,
  onCommitExams,
}: ExamScheduleScannerModalProps) {
  const [stage, setStage] = useState<ScannerStage>('idle');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [mimeType, setMimeType] = useState<string | undefined>(undefined);
  const [sourceFileUrl, setSourceFileUrl] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedExamScheduleItem[]>([]);
  const [aiSource, setAiSource] = useState<'ai' | 'fallback'>('ai');
  const [warningText, setWarningText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);

  const resetModal = () => {
    setStage('idle');
    setRawText('');
    setFileName(null);
    setImageBase64(undefined);
    setMimeType(undefined);
    setSourceFileUrl(null);
    setRows([]);
    setWarningText(null);
    setErrorText(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCommitting && stage !== 'parsing' && stage !== 'uploading') {
        resetModal();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, isCommitting, stage]);

  if (!isOpen) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorText(null);
    setStage('uploading');
    setFileName(file.name);

    try {
      const uploaded = await uploadExamScheduleToStorage({ file });
      setImageBase64(uploaded.base64);
      setMimeType(file.type || uploaded.mimeType || 'application/pdf');
      setSourceFileUrl(uploaded.publicUrl);
      if (file.type === 'text/plain') {
        const txt = await file.text();
        setRawText(txt);
      }
      setStage('idle');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Dosya yüklenemedi.');
      setStage('idle');
    }
  };

  const runParse = async () => {
    setErrorText(null);
    if (!rawText.trim() && !imageBase64) {
      setErrorText('Lütfen bir sınav takvimi görseli/PDF yükleyin veya metin yapıştırın.');
      return;
    }
    const prevStage = stage;
    setStage('parsing');
    try {
      const result = await callExamScannerAi({
        rawText: rawText.trim(),
        imageBase64,
        mimeType,
        preferEdge,
      });
      setRows(result.exams);
      setAiSource(result.source);
      setWarningText(result.warning ?? null);
      setStage('review');
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Sınav takvimi ayrıştırılamadı.'
      );
      setStage(prevStage === 'review' ? 'review' : 'idle');
    }
  };

  const updateRow = (
    id: string,
    patch: Partial<ParsedExamScheduleItem>
  ) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              ...patch,
              needsReview: patch.needsReview !== undefined ? patch.needsReview : false,
            }
          : row
      )
    );
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const addManualRow = () => {
    const in10 = addDaysYmd(toYmdLocal(new Date()), 10);
    setRows((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        subject: 'Matematik',
        examTitle: 'Yeni Sınav',
        date: in10,
        topics: ['Genel Tekrar'],
        confidence: 1,
        needsReview: false,
      },
    ]);
  };

  const handleCommit = async () => {
    if (rows.length === 0 || isCommitting) return;
    setErrorText(null);
    const invalidRow = rows.find((r) => !isValidYmdDate(r.date));
    if (invalidRow) {
      setErrorText(
        `"${invalidRow.examTitle || invalidRow.subject}" satırı için geçerli bir sınav tarihi seçin.`
      );
      return;
    }

    setIsCommitting(true);
    try {
      const examEvents: Array<Omit<ExamCalendarEvent, 'id'>> = rows.map((r) => ({
        baslik: r.examTitle.trim() || `${r.subject} Sınavı`,
        dersAdi: r.subject.trim() || 'Genel',
        tarih: r.date,
        tur: 'okul_yazilisi',
        not: r.topics.join(', '),
        sourceFileUrl,
      }));

      // Her sınav için T-7, T-3, T-1 hazırlık blokları üret
      const todayYmd = toYmdLocal(new Date());
      const prepBlocks: Array<{
        dersAdi: string;
        konuNotu: string;
        baslangicZamani: string;
        sureDk: number;
        molaDk: number;
      }> = [];

      const offsets: Array<{ offset: number; label: string; duration: number }> = [
        { offset: -7, label: 'T-7 Konu Tarama', duration: 45 },
        { offset: -3, label: 'T-3 Soru Pekiştirme', duration: 40 },
        { offset: -1, label: 'T-1 Hızlı Özet', duration: 30 },
      ];

      rows.forEach((row) => {
        offsets.forEach((cfg, idx) => {
          const targetYmd = addDaysYmd(row.date, cfg.offset);
          const effectiveYmd = targetYmd >= todayYmd ? targetYmd : todayYmd;
          const [y, m, d] = effectiveYmd.split('-').map(Number);
          const dt = new Date(y, m - 1, d, 17 + idx, 0, 0, 0);
          prepBlocks.push({
            dersAdi: row.subject.trim() || 'Genel',
            konuNotu: `[${cfg.label}] ${row.examTitle} (${row.topics.slice(0, 2).join(', ') || 'Tekrar'})`,
            baslangicZamani: dt.toISOString(),
            sureDk: cfg.duration,
            molaDk: 10,
          });
        });
      });

      await onCommitExams({ examEvents, prepBlocks });
      setStage('committed');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sınavlar programa dağıtılamadı.');
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-scanner-modal-title"
      onClick={resetModal}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl shadow-2xl"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <div>
              <h2
                id="exam-scanner-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Sınav Takvimi & Müfredat Tarayıcı (AI)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Okul sınav listesi veya dershane takvimini yükle; T-7, T-3 ve T-1 hazırlık bloklarını otomatik dağıt.
              </p>
            </div>
          </div>
          <GlassActionButton
            type="button"
            variant="secondary"
            iconOnly
            onClick={resetModal}
            aria-label="Tarayıcıyı kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        <div className="p-5 space-y-5">
          {errorText && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorText}
            </div>
          )}

          {(stage === 'idle' || stage === 'uploading' || stage === 'parsing') && (
            <div className="space-y-4">
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center cursor-pointer hover:border-sky-500 dark:border-[#252d3d] dark:bg-[#07090d]">
                <Upload className="h-6 w-6 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {fileName ? `Seçili dosya: ${fileName}` : 'PDF veya Sınav Takvimi Fotoğrafı Seç (PNG/JPG/PDF)'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Düşük güven puanlı satırlar sarı ile işaretlenerek onayına sunulur.
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf,.txt"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="exam-scanner-text"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Veya Sınav Listesini Metin Olarak Yapıştır
                  </label>
                  <GlassInteractiveButton
                    contentClassName="relative z-10 inline-flex items-center"
                    onClick={() =>
                      setRawText(
                        `2026-12-22 Matematik 1. Dönem 2. Yazılı — Fonksiyonlar, Polinomlar\n2026-12-26 Fizik Ortak Sınav — Newton Hareket Yasaları\n2026-12-29 Kimya Yazılısı — Mol Kavramı, Gazlar`
                      )
                    }
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-sky-800 hover:underline dark:text-sky-300"
                  >
                    Örnek Liste Doldur
                  </GlassInteractiveButton>
                </div>
                <textarea
                  id="exam-scanner-text"
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Örn: 22.12.2026 Matematik Yazılısı (Türev, Limit)..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={resetModal}
                >
                  Vazgeç
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="sky"
                  size="md"
                  disabled={stage === 'parsing' || stage === 'uploading'}
                  onClick={() => void runParse()}
                >
                  {stage === 'parsing' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      AI Takvimi Ayrıştırıyor...
                    </>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      Takvimi Tara & Önizle
                    </>
                  )}
                </GlassActionButton>
              </div>
            </div>
          )}

          {stage === 'review' && (
            <div className="space-y-4">
              {aiSource === 'fallback' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>
                    {warningText ||
                      'AI servisine ulaşılamadığı için yerel ayrıştırıcı kullanıldı. Lütfen sarı satırları kontrol edin.'}
                  </span>
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => void runParse()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Yeniden Dene
                  </GlassActionButton>
                </div>
              )}

              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ayrıştırılan Sınavlar ({rows.length}) — Sarı satırlar düşük güven skorludur (&lt;0.80)
                </p>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={addManualRow}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Satır Ekle
                </GlassActionButton>
              </div>

              {/* ParsedExamReviewTable */}
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-[#1f2633]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-[#07090d] dark:text-slate-300">
                    <tr>
                      <th className="w-[15%] px-2.5 py-2.5 font-semibold">Ders</th>
                      <th className="w-[24%] px-2.5 py-2.5 font-semibold">Sınav Adı</th>
                      <th className="w-[18%] px-2.5 py-2.5 font-semibold">Tarih</th>
                      <th className="w-[26%] px-2.5 py-2.5 font-semibold">Konular</th>
                      <th className="w-[10%] px-2 py-2.5 font-semibold">Güven</th>
                      <th className="w-[7%] px-2 py-2.5 font-semibold text-right">Sil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1f2633]">
                    {rows.map((row) => {
                      const isLow = row.confidence < 0.8 || row.needsReview;
                      return (
                        <tr
                          key={row.id}
                          className={
                            isLow
                              ? 'bg-amber-50/80 dark:bg-amber-950/25'
                              : 'bg-white dark:bg-[#11161f]'
                          }
                        >
                          <td className="px-2 py-2 align-middle">
                            <input
                              type="text"
                              value={row.subject}
                              aria-label="Ders adı"
                              onChange={(e) => updateRow(row.id, { subject: e.target.value })}
                              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                            />
                          </td>
                          <td className="px-2 py-2 align-middle">
                            <input
                              type="text"
                              value={row.examTitle}
                              aria-label="Sınav adı"
                              onChange={(e) => updateRow(row.id, { examTitle: e.target.value })}
                              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                            />
                          </td>
                          <td className="px-2 py-2 align-middle">
                            <input
                              type="date"
                              value={row.date}
                              aria-label="Sınav tarihi"
                              onChange={(e) => updateRow(row.id, { date: e.target.value })}
                              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                            />
                          </td>
                          <td className="px-2 py-2 align-middle">
                            <input
                              type="text"
                              value={row.topics.join(', ')}
                              aria-label="Sınav konuları"
                              onChange={(e) =>
                                updateRow(row.id, {
                                  topics: e.target.value
                                    .split(',')
                                    .map((t) => t.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                            />
                          </td>
                          <td className="px-2 py-2 font-mono-tabular whitespace-nowrap align-middle">
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                %{Math.round(row.confidence * 100)}
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                %{Math.round(row.confidence * 100)}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right align-middle">
                            <GlassInteractiveButton
                              contentClassName="relative z-10 inline-flex items-center justify-center"
                              onClick={() => removeRow(row.id)}
                              aria-label={`${row.examTitle} satırını kaldır`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </GlassInteractiveButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setStage('idle')}
                >
                  Geri Dön
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="emerald"
                  size="md"
                  disabled={rows.length === 0 || isCommitting}
                  onClick={() => void handleCommit()}
                >
                  {isCommitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Programa Dağıt ({rows.length * 3} Hazırlık Bloğu)
                </GlassActionButton>
              </div>
            </div>
          )}

          {stage === 'committed' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-6 text-center space-y-3 dark:border-emerald-500/35 dark:bg-emerald-950/25">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Sınav Takvimi ve T-7 / T-3 / T-1 Hazırlık Blokları Eklendi
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {rows.length} sınav takvime işlendi ve toplam {rows.length * 3} çalışma bloğu haftalık programına yerleştirildi.
              </p>
              <GlassActionButton
                type="button"
                variant="sky"
                size="md"
                onClick={resetModal}
              >
                Programıma Dön
              </GlassActionButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
