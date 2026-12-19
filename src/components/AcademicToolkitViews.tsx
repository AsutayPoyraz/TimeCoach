// src/components/AcademicToolkitViews.tsx
// Öğrenci Akademik Araç Seti:
// 1. Deneme Sınavı & Net Takip Modülü (TYT / AYT / LGS)
// 2. Yanlış Soru Kutusu & 3-7-21 Gün Aralıklı Tekrar
// 3. YKS / LGS / Lise Müfredatı Konu İlerleme Haritası

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  FileUp,
  Headphones,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassPanelTransition,
  GlassSegmentedControl,
} from './GlassMotionControls';
import type {
  CurriculumTopicStatus,
  ExamCalendarEvent,
  MiniQuizResult,
  MistakeCard,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  TrialExamRecord,
  TrialExamType,
} from '../types/timecoach';
import {
  CURRICULUM_CATALOG,
  EXAM_ROW_TEMPLATES,
  MISTAKE_REASON_LABELS,
  calculateSubjectNet,
  computeCurriculumProgress,
  computeExamTrendAndTarget,
  getCurriculumCatalogForProfile,
  getMistakeStageLabel,
  isMistakeReviewDue,
  isValidYmdDate,
  summarizeTrialExams,
  toYmdLocal,
  validateTrialExamRows,
} from '../utils/academicFeatures';
import {
  computeWhatIfSliderBounds,
  simulateWhatIfExamOutcome,
} from '../utils/phase4Features';
import { computeMistakeRootCauseReport } from '../utils/coachingInsights';
import {
  calculateQuestionPaceSec,
  summarizeBranchTrialExams,
} from '../utils/coachingSuite2';
import { buildExamCurriculumBridge } from '../utils/roleEnhancements';
import { readFileAsDataUrlWithRetry, validatePickedFile } from '../utils/fileReaderRetry';
import { compressMistakeImageFile } from './QualityEnhancements';
import { callTwinQuestionAi, uploadMistakeImageToStorage } from '../lib/v2Service';
import { RecallQualityButtons, SpacedRepetitionQueue } from './SpacedRepetitionQueue';
import { TwinQuestionQuizModal } from './TwinQuestionQuizModal';
import { ExamTempoSimulator } from './ExamTempoSimulator';
import { AudioReviewPlayerModal } from './AudioReviewPlayerModal';
import { SOLUTION_ORDER_PRESETS } from '../utils/focusCoachingSuite3';

interface TrialExamsSectionProps {
  exams: TrialExamRecord[];
  mistakeCards?: MistakeCard[];
  curriculumStatus?: Record<string, CurriculumTopicStatus>;
  sinifDuzeyi?: string;
  hedefSinav?: string;
  userUid?: string;
  hedefNet?: number | null;
  onUpdateTargetNet?: (hedefNet: number | null) => void;
  onAddExam: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
    isBranchExam?: boolean;
    branchSubject?: string | null;
    durationMin?: number | null;
    totalQuestions?: number | null;
    cozumSirasi?: string[];
  }) => void;
  onDeleteExam: (examId: string) => void;
  onBoostSubjectBlock: (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => Promise<void>;
  onUpdateCurriculumStatus?: (topicId: string, status: CurriculumTopicStatus) => void;
}

const DEFAULT_ROWS_BY_TYPE: Record<TrialExamType, string[]> = {
  TYT: ['Türkçe', 'Matematik', 'Fizik', 'Kimya'],
  AYT: ['Matematik', 'Fizik', 'Kimya', 'Biyoloji'],
  LGS: ['Türkçe', 'Matematik', 'Fen Bilimleri', 'İnkılap Tarihi'],
  'Okul Denemesi': ['Matematik', 'Türkçe'],
};

export function TrialExamsSection({
  exams,
  mistakeCards = [],
  curriculumStatus = {},
  sinifDuzeyi,
  hedefSinav,
  userUid = 'local-user',
  hedefNet,
  onUpdateTargetNet,
  onAddExam,
  onDeleteExam,
  onBoostSubjectBlock,
  onUpdateCurriculumStatus,
}: TrialExamsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [sinavAdi, setSinavAdi] = useState('');
  const [sinavTipi, setSinavTipi] = useState<TrialExamType>('TYT');
  const [isBranchExam, setIsBranchExam] = useState(false);
  const [branchSubject, setBranchSubject] = useState('Matematik');
  const [durationMinInput, setDurationMinInput] = useState('45');
  const [solutionOrderId, setSolutionOrderId] = useState<string>('');
  const [tarih, setTarih] = useState(() => toYmdLocal(new Date()));
  const [rows, setRows] = useState<
    Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>
  >(() =>
    DEFAULT_ROWS_BY_TYPE.TYT.map((dersAdi) => ({
      dersAdi,
      dogru: 15,
      yanlis: 3,
      bos: 2,
    }))
  );
  const [targetInput, setTargetInput] = useState<string>(() =>
    hedefNet !== null && hedefNet !== undefined ? String(hedefNet) : ''
  );
  const [targetError, setTargetError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);
  const [isBoosting, setIsBoosting] = useState(false);
  const [radarNotice, setRadarNotice] = useState<string | null>(null);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [subView, setSubView] = useState<'chart' | 'simulator' | 'tempo'>('chart');
  const [examModeFilter, setExamModeFilter] = useState<'all' | 'full' | 'branch'>('all');
  const [branchSubjectFilter, setBranchSubjectFilter] = useState<string>('Tümü');
  const [simDeltas, setSimDeltas] = useState<Record<string, number>>({});
  const examLockRef = useRef(false);
  const boostLockRef = useRef(false);
  const examFormRef = useRef<HTMLFormElement>(null);
  const examNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTargetInput(hedefNet !== null && hedefNet !== undefined ? String(hedefNet) : '');
    setTargetError(null);
  }, [hedefNet]);

  useEffect(() => {
    if (!showForm) return;
    const timer = window.setTimeout(() => {
      examFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      examNameInputRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [showForm]);

  const summary = useMemo(() => summarizeTrialExams(exams), [exams]);
  const branchSummary = useMemo(
    () =>
      summarizeBranchTrialExams(
        exams,
        branchSubjectFilter === 'Tümü' ? undefined : branchSubjectFilter
      ),
    [branchSubjectFilter, exams]
  );
  const examCurriculumBridge = useMemo(
    () =>
      buildExamCurriculumBridge({
        trialExams: exams,
        curriculumStatus,
        sinifDuzeyi,
        hedefSinav,
      }),
    [curriculumStatus, exams, hedefSinav, sinifDuzeyi]
  );
  const rootCauseReport = useMemo(
    () => computeMistakeRootCauseReport(mistakeCards),
    [mistakeCards]
  );
  const trend = useMemo(
    () => computeExamTrendAndTarget(exams, hedefNet),
    [exams, hedefNet]
  );
  const sortedExams = useMemo(
    () =>
      [...exams].sort(
        (a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt)
      ),
    [exams]
  );
  const filteredSortedExams = useMemo(
    () =>
      sortedExams.filter((exam) => {
        if (examModeFilter === 'full' && exam.isBranchExam) return false;
        if (examModeFilter === 'branch') {
          if (!exam.isBranchExam) return false;
          if (
            branchSubjectFilter !== 'Tümü' &&
            (exam.branchSubject || exam.dersSonuclari[0]?.dersAdi) !== branchSubjectFilter
          ) {
            return false;
          }
        }
        return true;
      }),
    [branchSubjectFilter, examModeFilter, sortedExams]
  );

  const simulatorBaseExamType: TrialExamType = sortedExams[0]?.sinavTipi ?? sinavTipi;
  const simulatorBaseSubjects = useMemo(() => {
    const latest = sortedExams[0];
    if (latest && latest.dersSonuclari.length > 0) {
      return latest.dersSonuclari.map((s) => ({ dersAdi: s.dersAdi, net: s.net }));
    }
    return DEFAULT_ROWS_BY_TYPE[simulatorBaseExamType].map((dersAdi) => ({
      dersAdi,
      net: 15,
    }));
  }, [sortedExams, simulatorBaseExamType]);

  const whatIfOutcome = useMemo(
    () =>
      simulateWhatIfExamOutcome({
        examType: simulatorBaseExamType,
        baseSubjectNets: simulatorBaseSubjects,
        netDeltas: simDeltas,
      }),
    [simulatorBaseExamType, simulatorBaseSubjects, simDeltas]
  );

  const handleExamTypeChange = (nextType: TrialExamType) => {
    setSinavTipi(nextType);
    setRows(
      DEFAULT_ROWS_BY_TYPE[nextType].map((dersAdi) => ({
        dersAdi,
        dogru: 15,
        yanlis: 2,
        bos: 3,
      }))
    );
  };

  const applyExamTemplate = (templateKey: (typeof EXAM_ROW_TEMPLATES)[number]['key']) => {
    const tpl = EXAM_ROW_TEMPLATES.find((t) => t.key === templateKey);
    if (!tpl) return;
    setSinavTipi(tpl.sinavTipi);
    if (!sinavAdi.trim()) {
      setSinavAdi(`${tpl.shortLabel} Denemesi`);
    }
    setRows(
      tpl.rows.map((r) => ({
        dersAdi: r.dersAdi,
        dogru: Math.round(r.maxSoru * 0.65),
        yanlis: Math.max(1, Math.round(r.maxSoru * 0.1)),
        bos: Math.max(0, r.maxSoru - Math.round(r.maxSoru * 0.65) - Math.max(1, Math.round(r.maxSoru * 0.1))),
      }))
    );
  };

  const handleSaveTarget = (e: FormEvent) => {
    e.preventDefault();
    if (!onUpdateTargetNet) return;
    setTargetError(null);
    const raw = targetInput.trim();
    if (!raw) {
      onUpdateTargetNet(null);
      return;
    }
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 160) {
      setTargetError('Hedef net değeri 0 ile 160 arasında olmalıdır.');
      return;
    }
    onUpdateTargetNet(parsed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (examLockRef.current || isSubmittingExam) return;
    setFormError(null);
    if (sinavAdi.trim().length < 2) {
      setFormError('Lütfen deneme sınavı adını girin (örn. TYT Genel #3).');
      return;
    }
    if (!isValidYmdDate(tarih)) {
      setFormError('Lütfen geçerli bir sınav tarihi seçin.');
      return;
    }
    const validRows = rows.filter((r) => r.dersAdi.trim().length > 0);
    if (validRows.length === 0) {
      setFormError('En az bir ders sonucu girmelisiniz.');
      return;
    }
    const rowCheck = validateTrialExamRows(sinavTipi, validRows);
    if (!rowCheck.ok) {
      setFormError(rowCheck.error ?? 'Geçersiz deneme sınavı soru dağılımı.');
      return;
    }

    const parsedDuration = Number(durationMinInput);
    if (isBranchExam && (!Number.isFinite(parsedDuration) || parsedDuration < 5 || parsedDuration > 300)) {
      setFormError('Branş denemesi süresi 5 ile 300 dakika arasında olmalıdır.');
      return;
    }

    const totalQ = validRows.reduce((acc, r) => acc + r.dogru + r.yanlis + r.bos, 0);

    examLockRef.current = true;
    setIsSubmittingExam(true);
    try {
      onAddExam({
        sinavAdi: sinavAdi.trim(),
        sinavTipi,
        tarih,
        rows: validRows,
        isBranchExam,
        branchSubject: isBranchExam ? (branchSubject.trim() || validRows[0].dersAdi) : null,
        durationMin:
          Number.isFinite(parsedDuration) && parsedDuration > 0
            ? Math.round(parsedDuration)
            : null,
        totalQuestions: totalQ > 0 ? totalQ : null,
        cozumSirasi: SOLUTION_ORDER_PRESETS.find((p) => p.id === solutionOrderId)?.order,
      });
      setSinavAdi('');
      setSolutionOrderId('');
      setShowForm(false);
    } finally {
      window.setTimeout(() => {
        examLockRef.current = false;
        setIsSubmittingExam(false);
      }, 150);
    }
  };

  const handleBoostSafe = async (
    subject: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => {
    if (boostLockRef.current || isBoosting) return;
    boostLockRef.current = true;
    setIsBoosting(true);
    setRadarError(null);
    if (options?.konuNotu) {
      setRadarNotice(null);
    }
    try {
      await onBoostSubjectBlock(subject, options);
      if (options?.konuNotu) {
        setRadarNotice(
          `${subject} için ${options.sureDk ?? 40} dk "${options.konuNotu}" bloğu programına eklendi.`
        );
      }
    } catch (err) {
      setRadarError(
        err instanceof Error ? err.message : `${subject} odak bloğu eklenemedi.`
      );
    } finally {
      boostLockRef.current = false;
      setIsBoosting(false);
    }
  };

  const liveTotalNet = useMemo(
    () =>
      Math.round(
        rows.reduce(
          (acc, r) => acc + calculateSubjectNet(r.dogru, r.yanlis, sinavTipi),
          0
        ) * 100
      ) / 100,
    [rows, sinavTipi]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Deneme Sınavı & Net Takibi
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            TYT/AYT için 4 yanlış 1 net, LGS için 3 yanlış 1 net kuralıyla otomatik net hesaplanır.
          </p>
        </div>
        <GlassActionButton
          variant="primary"
          size="md"
          onClick={() => setShowForm((v) => !v)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showForm ? 'Formu Kapat' : 'Deneme Sonucu Ekle'}
        </GlassActionButton>
      </div>

      {/* Özet Metrik Kartları */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-3">
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kayıtlı Deneme</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {summary.totalExams}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Son Toplam Net</p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className="font-mono-tabular text-2xl font-semibold text-sky-800 dark:text-sky-300">
              {summary.latestTotalNet}
            </p>
            {summary.netDelta !== null && (
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  summary.netDelta >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {summary.netDelta >= 0 ? `+${summary.netDelta}` : summary.netDelta} önceki denemeye göre
              </span>
            )}
          </div>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Güçlendirilmesi Önerilen Ders
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {summary.weakestSubject ?? 'Henüz yok'}
            </p>
            {summary.weakestSubject && (
              <GlassActionButton
                variant="sky"
                size="md"
                disabled={isBoosting}
                onClick={() => void handleBoostSafe(summary.weakestSubject!)}
              >
                +50 dk Tekrar Ekle
              </GlassActionButton>
            )}
          </div>
        </div>
      </div>

      {/* Deneme – Müfredat – Program Otomatik Köprüsü */}
      {examCurriculumBridge.items.length > 0 && (
        <section
          aria-label="Deneme müfredat program köprüsü"
          data-testid="exam-curriculum-bridge"
          className="tc-glass-panel rounded-2xl p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                <BookOpen className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                Deneme–Müfredat–Program Köprüsü
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {examCurriculumBridge.latestExamTitle
                  ? `${examCurriculumBridge.latestExamTitle} sonuçlarına göre net artışı için öncelikli müfredat konuları:`
                  : 'Son denemeye göre öncelikli müfredat konuları:'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {examCurriculumBridge.items.map((item) => (
              <div
                key={item.topicId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.dersAdi} · {item.konu}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      {item.currentStatus === 'tekrar_gerekli'
                        ? 'Tekrar Gerekli'
                        : item.currentStatus === 'calisiliyor'
                        ? 'Çalışılıyor'
                        : 'Başlanmadı'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {item.priorityReason}
                  </p>
                </div>

                <div className="flex justify-end">
                  <GlassActionButton
                    variant="sky"
                    size="xs"
                    disabled={isBoosting}
                    onClick={() => {
                      onUpdateCurriculumStatus?.(item.topicId, 'tekrar_gerekli');
                      void handleBoostSafe(item.dersAdi, {
                        konuNotu: `Deneme Köprüsü: ${item.konu}`,
                        sureDk: item.recommendedDurationDk,
                      });
                    }}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Müfredatı İşaretle &amp; Programa Ekle ({item.recommendedDurationDk} dk)
                  </GlassActionButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Neden Net Kaybediyorum? — Hata Kök Neden Radarı */}
      <section
        aria-label="Hata kök neden radarı"
        data-testid="mistake-root-cause-radar"
        className="tc-glass-panel rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Layers className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Neden Net Kaybediyorum? (Hata Kök Neden Radarı)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {rootCauseReport.hasData
                ? `${rootCauseReport.totalCards} yanlış kartı analiz edildi · Baskın neden: ${rootCauseReport.dominantLabel} (%${rootCauseReport.dominantPct})${rootCauseReport.topSubject ? ` · En yoğun ders: ${rootCauseReport.topSubject}` : ''}`
                : rootCauseReport.adviceText}
            </p>
          </div>

          {rootCauseReport.hasData && (
            <GlassActionButton
              variant="sky"
              size="sm"
              disabled={isBoosting}
              onClick={() =>
                void handleBoostSafe(
                  rootCauseReport.topSubject || summary.weakestSubject || 'Matematik',
                  {
                    konuNotu: rootCauseReport.recommendedBlockNote,
                    sureDk: rootCauseReport.recommendedDurationDk,
                  }
                )
              }
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              +{rootCauseReport.recommendedDurationDk} dk Odak Bloğu Planla
            </GlassActionButton>
          )}
        </div>

        {rootCauseReport.hasData && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {rootCauseReport.slices.map((slice) => {
                const isDominant = slice.reason === rootCauseReport.dominantReason;
                return (
                  <div
                    key={slice.reason}
                    className={`rounded-xl border p-3 space-y-1.5 ${
                      isDominant
                        ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-950/20'
                        : 'border-slate-200 bg-slate-50/70 dark:border-[#1f2633] dark:bg-[#07090d]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {slice.label}
                      </span>
                      <span className="font-mono-tabular font-bold text-slate-800 dark:text-slate-200">
                        %{slice.percentage}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isDominant
                            ? 'bg-amber-600 dark:bg-amber-400'
                            : 'bg-sky-600 dark:bg-sky-500'
                        }`}
                        style={{ width: `${slice.percentage}%` }}
                      />
                    </div>
                    <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                      {slice.count} soru kaydı
                    </p>
                  </div>
                );
              })}
            </div>

            <p className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
              <strong className="font-semibold text-slate-900 dark:text-white">Koç Stratejisi: </strong>
              {rootCauseReport.adviceText}
            </p>
          </>
        )}

        {radarError && (
          <p
            role="alert"
            className="text-xs font-medium text-red-700 dark:text-red-400"
          >
            {radarError}
          </p>
        )}

        {radarNotice && (
          <p
            role="status"
            className="text-xs font-semibold text-emerald-800 dark:text-emerald-300"
          >
            {radarNotice}
          </p>
        )}
      </section>

      {/* Alt Görünüm Sekmeleri: Net Grafiği / Net Simülatörü / Tempo & Turlama */}
      <GlassSegmentedControl<'chart' | 'simulator' | 'tempo'>
        ariaLabel="Deneme analizi alt görünümleri"
        roleMode="tablist"
        layout="wrap"
        value={subView}
        onChange={setSubView}
        options={[
          { id: 'chart', label: 'Net Grafiği' },
          { id: 'simulator', label: 'Net Simülatörü' },
          { id: 'tempo', label: 'Tempo & Turlama' },
        ]}
      />

      {/* Hedef Net & Net Gelişim Trend Grafiği / Simülatör */}
      {subView === 'chart' ? (
      <GlassPanelTransition key="exam-chart">
      <section
        aria-label="Hedef net ve gelişim trend grafiği"
        className="tc-glass-panel rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Target className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Net Gelişim Grafiği &amp; Hedef Tahmini
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {trend.targetNet !== null
                ? trend.targetGap !== null && trend.targetGap <= 0
                  ? `Hedefin (${trend.targetNet} Net) aşıldı (${Math.abs(trend.targetGap)} net fazlan var).`
                  : `${trend.targetNet} net hedefi için kalan fark: ${trend.targetGap} net (%${trend.targetReachedPct ?? 0} tamamlandı).`
                : 'Hedef toplam netini belirleyerek denemeler arası gelişimini grafikte takip edebilirsin.'}
            </p>
          </div>

          {onUpdateTargetNet && (
            <div className="space-y-1">
              <form noValidate onSubmit={handleSaveTarget} className="flex flex-wrap items-center gap-2">
                <label htmlFor="target-net-input" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Hedef Net:
                </label>
                <input
                  id="target-net-input"
                  type="number"
                  min={0}
                  max={160}
                  step="0.25"
                  value={targetInput}
                  onChange={(e) => {
                    setTargetInput(e.target.value);
                    if (targetError) setTargetError(null);
                  }}
                  placeholder="Örn: 85"
                  className="w-24 min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
                <GlassActionButton type="submit" variant="primary" size="md">
                  Hedefi Kaydet
                </GlassActionButton>
              </form>
              {targetError && (
                <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-300">
                  {targetError}
                </p>
              )}
            </div>
          )}
        </div>

        {trend.targetNet !== null && trend.targetReachedPct !== null && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
              <span>Son Toplam Net: {trend.latestTotalNet}</span>
              <span>Hedef: {trend.targetNet} Net (%{trend.targetReachedPct})</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
              <div
                className="h-full rounded-full bg-sky-600 transition-all"
                style={{ width: `${trend.targetReachedPct}%` }}
              />
            </div>
          </div>
        )}

        {trend.points.length > 0 && (() => {
          const chartW = 640;
          const chartH = 190;
          const padL = 56;
          const padR = 24;
          const padT = 22;
          const padB = 34;
          const plotStartX = padL + 28;
          const plotEndX = chartW - padR - 22;
          const plotW = Math.max(120, plotEndX - plotStartX);
          const innerH = chartH - padT - padB;
          const maxVal = Math.max(
            20,
            trend.targetNet ?? 0,
            ...trend.points.map((p) => p.toplamNet)
          );
          const minVal = Math.min(0, ...trend.points.map((p) => p.toplamNet));
          const span = Math.max(10, maxVal - minVal);
          const toY = (val: number) =>
            padT + innerH - ((val - minVal) / span) * innerH;
          const toX = (idx: number) =>
            trend.points.length === 1
              ? plotStartX + plotW / 2
              : plotStartX + (idx / (trend.points.length - 1)) * plotW;

          const polyPoints = trend.points
            .map((p, idx) => `${toX(idx).toFixed(1)},${toY(p.toplamNet).toFixed(1)}`)
            .join(' ');
          const targetY =
            trend.targetNet !== null ? toY(trend.targetNet) : null;

          return (
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full min-w-[320px] h-48"
                role="img"
                aria-label="Deneme toplam net trend çizgi grafiği"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const val = Math.round((minVal + span * ratio) * 10) / 10;
                  const y = toY(val);
                  return (
                    <g key={ratio}>
                      <line
                        x1={padL}
                        x2={chartW - padR}
                        y1={y}
                        y2={y}
                        className="stroke-slate-200 dark:stroke-[#1f2633]"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 dark:fill-slate-400 text-[11px]"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {targetY !== null && (
                  <g>
                    <line
                      x1={padL}
                      x2={chartW - padR}
                      y1={targetY}
                      y2={targetY}
                      stroke="#10b981"
                      strokeWidth="1.5"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={chartW - padR}
                      y={Math.max(12, targetY - 5)}
                      textAnchor="end"
                      className="fill-emerald-700 dark:fill-emerald-400 text-[11px] font-semibold"
                    >
                      Hedef: {trend.targetNet}
                    </text>
                  </g>
                )}

                {trend.points.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={polyPoints}
                  />
                )}

                {trend.points.map((pt, idx) => {
                  const cx = toX(idx);
                  const cy = toY(pt.toplamNet);
                  return (
                    <g key={pt.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r="5"
                        fill="#0284c7"
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      <text
                        x={cx}
                        y={Math.max(12, cy - 10)}
                        textAnchor="middle"
                        className="fill-slate-900 dark:fill-slate-100 text-[11px] font-bold"
                      >
                        {pt.toplamNet}
                      </text>
                      <text
                        x={cx}
                        y={chartH - 10}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[11px]"
                      >
                        {pt.tarih.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          );
        })()}

        {trend.subjectStats.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {trend.subjectStats.map((st) => (
              <div
                key={st.dersAdi}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                  <span>{st.dersAdi}</span>
                  <span className="font-mono-tabular text-sky-800 dark:text-sky-300">
                    Son: {st.lastNet}
                  </span>
                </div>
                <p className="mt-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  Ort: {st.avgNet} · En Yüksek: {st.bestNet}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
      </GlassPanelTransition>
      ) : subView === 'simulator' ? (
      <GlassPanelTransition key="exam-simulator">
      <section
        aria-label="Akıllı Sınav Koçluğu Net Simülatörü"
        className="tc-glass-panel rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Net Simülatörü (Senaryo Analizi · {whatIfOutcome.examType})
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Ders bazlı net artış veya düşüşlerini kaydırarak tahmini puan ve sıralama değişimini anlık gör.
            </p>
          </div>
          <GlassActionButton
            variant="secondary"
            size="sm"
            onClick={() => setSimDeltas({})}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Simülasyonu Sıfırla
          </GlassActionButton>
        </div>

        {/* Simülasyon KPI Özeti */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Simüle Toplam Net
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {whatIfOutcome.projectedTotalNet}
              </span>
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  whatIfOutcome.netDelta > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : whatIfOutcome.netDelta < 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {whatIfOutcome.netDelta >= 0 ? `+${whatIfOutcome.netDelta}` : whatIfOutcome.netDelta} Net
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tahmini Puan (/{whatIfOutcome.maxTotalScore})
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-xl font-bold text-sky-800 dark:text-sky-300">
                {whatIfOutcome.projectedScore}
              </span>
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  whatIfOutcome.scoreDelta > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : whatIfOutcome.scoreDelta < 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {whatIfOutcome.scoreDelta >= 0 ? `+${whatIfOutcome.scoreDelta}` : whatIfOutcome.scoreDelta} Puan
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tahmini Sıralama Yaklaşımı
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {whatIfOutcome.projectedRank.toLocaleString('tr-TR')}.
              </span>
              {whatIfOutcome.rankImprovement > 0 && (
                <span className="font-mono-tabular text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  +{whatIfOutcome.rankImprovement.toLocaleString('tr-TR')} sıra kazanç
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Ders Bazlı Kaydırma Çubukları */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {whatIfOutcome.subjects.map((sub) => {
            const sliderId = `sim-slider-${sub.dersAdi.replace(/\s+/g, '-').toLowerCase()}`;
            const bounds = computeWhatIfSliderBounds(sub.baseNet, sub.maxQuestions);
            const rawDelta = Math.max(
              bounds.minDelta,
              Math.min(bounds.maxDelta, simDeltas[sub.dersAdi] ?? 0)
            );

            return (
              <div
                key={sub.dersAdi}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor={sliderId} className="font-semibold text-slate-900 dark:text-white">
                    {sub.dersAdi}
                  </label>
                  <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                    {sub.baseNet} →{' '}
                    <strong className="text-sky-800 dark:text-sky-300">{sub.projectedNet} Net</strong>{' '}
                    <span className={sub.deltaNet >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                      ({sub.deltaNet >= 0 ? `+${sub.deltaNet}` : sub.deltaNet})
                    </span>
                  </span>
                </div>
                <input
                  id={sliderId}
                  type="range"
                  min={bounds.minDelta}
                  max={bounds.maxDelta}
                  step={0.5}
                  disabled={bounds.disabled}
                  value={rawDelta}
                  onChange={(e) =>
                    setSimDeltas((prev) => ({
                      ...prev,
                      [sub.dersAdi]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                />
                <div className="flex justify-between font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{bounds.minDelta} net</span>
                  <span>Mevcut: {sub.baseNet}</span>
                  <span>+{bounds.maxDelta} (Tavan: {sub.maxQuestions})</span>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Not: Bu hesaplama geçmiş ÖSYM/MEB katsayılarına dayalı tahmini bir Senaryo simülasyonudur; resmî yerleştirme sıralamaları yılın standart sapmasına göre farklılık gösterebilir.
        </p>
      </section>
      </GlassPanelTransition>
      ) : (
      <GlassPanelTransition key="exam-tempo">
        <ExamTempoSimulator
          cards={mistakeCards}
          userUid={userUid}
          onBoostSubjectBlock={onBoostSubjectBlock}
        />
      </GlassPanelTransition>
      )}

      {/* Yeni Deneme Formu */}
      {showForm && (
        <form
          ref={examFormRef}
          noValidate
          onSubmit={handleSubmit}
          className="tc-glass-panel overflow-hidden rounded-2xl"
        >
          <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
          <div className="p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hazır Sınav Şablonu Uygula
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAM_ROW_TEMPLATES.map((tpl) => (
                  <GlassInteractiveButton
                    key={tpl.key}
                    onClick={() => applyExamTemplate(tpl.key)}
                    contentClassName="relative z-10 inline-flex items-center"
                    className="min-h-[36px] rounded-full border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-sky-50 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:bg-[#132539] dark:hover:border-sky-500/60"
                  >
                    {tpl.shortLabel}
                  </GlassInteractiveButton>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Deneme Biçimi:
                </span>
                <GlassSegmentedControl<'full' | 'branch'>
                  ariaLabel="Deneme türü seçimi"
                  roleMode="group"
                  size="sm"
                  value={isBranchExam ? 'branch' : 'full'}
                  onChange={(mode) => {
                    const nextBranch = mode === 'branch';
                    setIsBranchExam(nextBranch);
                    if (nextBranch) {
                      const sub = branchSubject.trim() || 'Matematik';
                      setRows([{ dersAdi: sub, dogru: 26, yanlis: 4, bos: 10 }]);
                      if (!sinavAdi.trim()) {
                        setSinavAdi(`${sub} Branş Denemesi`);
                      }
                    } else {
                      handleExamTypeChange(sinavTipi);
                    }
                  }}
                  options={[
                    { id: 'full', label: 'Tam Deneme' },
                    { id: 'branch', label: 'Branş Denemesi' },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {isBranchExam && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="branch-subject-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Branş:
                    </label>
                    <input
                      id="branch-subject-select"
                      type="text"
                      value={branchSubject}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBranchSubject(val);
                        setRows((prev) =>
                          prev.length === 1
                            ? [{ ...prev[0], dersAdi: val }]
                            : prev
                        );
                      }}
                      placeholder="Örn: Matematik"
                      className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    />
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <label htmlFor="exam-duration-min" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Süre (dk):
                  </label>
                  <input
                    id="exam-duration-min"
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinInput}
                    onChange={(e) => setDurationMinInput(e.target.value)}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                  />
                </div>
                {!isBranchExam && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="exam-solution-order" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Çözüm Sırası:
                    </label>
                    <select
                      id="exam-solution-order"
                      value={solutionOrderId}
                      onChange={(e) => setSolutionOrderId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                    >
                      <option value="">Belirtme</option>
                      {SOLUTION_ORDER_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="exam-name"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Deneme Adı
                </label>
                <input
                  ref={examNameInputRef}
                  id="exam-name"
                  type="text"
                  value={sinavAdi}
                  onChange={(e) => setSinavAdi(e.target.value)}
                  placeholder="Örn: TYT Genel Deneme #3"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="exam-type"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Sınav Türü
                </label>
                <select
                  id="exam-type"
                  value={sinavTipi}
                  onChange={(e) => handleExamTypeChange(e.target.value as TrialExamType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="TYT">TYT (4Y = 1D)</option>
                  <option value="AYT">AYT (4Y = 1D)</option>
                  <option value="LGS">LGS (3Y = 1D)</option>
                  <option value="Okul Denemesi">Okul Denemesi</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="exam-date"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Tarih
                </label>
                <input
                  id="exam-date"
                  type="date"
                  value={tarih}
                  onChange={(e) => setTarih(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ders Bazlı Doğru / Yanlış / Boş
                </span>
                <GlassActionButton
                  variant="sky"
                  size="xs"
                  onClick={() =>
                    setRows((prev) => [
                      ...prev,
                      { dersAdi: '', dogru: 0, yanlis: 0, bos: 0 },
                    ])
                  }
                >
                  + Ders Satırı Ekle
                </GlassActionButton>
              </div>

              {rows.map((row, idx) => {
                const net = calculateSubjectNet(row.dogru, row.yanlis, sinavTipi);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-12 md:items-end dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Ders Adı
                      </label>
                      <input
                        type="text"
                        value={row.dersAdi}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dersAdi: e.target.value } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Doğru
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.dogru}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dogru: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Yanlış
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.yanlis}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, yanlis: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Boş
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.bos}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, bos: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-sky-800 dark:text-sky-300">
                        {net} Net
                      </span>
                      {rows.length > 1 && (
                        <GlassActionButton
                          variant="secondary"
                          iconOnly
                          onClick={() =>
                            setRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`${row.dersAdi || 'Ders'} satırını kaldır`}
                        >
                          <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                        </GlassActionButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-300" role="alert">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hesaplanan Toplam Net: {liveTotalNet}
              </span>
              <GlassActionButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmittingExam}
              >
                {isSubmittingExam && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isSubmittingExam ? 'Kaydediliyor...' : 'Denemeyi Kaydet'}
              </GlassActionButton>
            </div>
          </div>
        </form>
      )}

      {/* Branş Denemesi & Süre Analizi Filtre ve Özeti (#4) */}
      {exams.length > 0 && (
        <section
          aria-label="Deneme türü filtresi ve branş süre analizi"
          data-testid="branch-exam-summary"
          className="tc-glass-panel rounded-2xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <GlassSegmentedControl<'all' | 'full' | 'branch'>
              ariaLabel="Kayıtlı deneme filtresi"
              roleMode="group"
              size="sm"
              layout="wrap"
              className="max-w-full"
              value={examModeFilter}
              onChange={setExamModeFilter}
              options={[
                { id: 'all', label: `Tümü (${exams.length})` },
                { id: 'full', label: `Tam Deneme (${exams.filter((e) => !e.isBranchExam).length})` },
                { id: 'branch', label: `Branş Denemesi (${exams.filter((e) => e.isBranchExam).length})` },
              ]}
            />

            {branchSummary.subjects.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="branch-filter-subject" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Branş Dersi:
                </label>
                <select
                  id="branch-filter-subject"
                  value={branchSubjectFilter}
                  onChange={(e) => setBranchSubjectFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="Tümü">Tüm Branşlar</option>
                  {branchSummary.subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {branchSummary.totalCount > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Branş Denemesi</p>
                <p className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {branchSummary.totalCount} adet
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Ort. Branş Net</p>
                <p className="font-mono-tabular text-sm font-bold text-sky-800 dark:text-sky-300">
                  {branchSummary.avgNet}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">En Yüksek Net</p>
                <p className="font-mono-tabular text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {branchSummary.bestNet}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Ort. Hız</p>
                <p className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {branchSummary.avgPaceSecPerQ !== null
                    ? `${branchSummary.avgPaceSecPerQ} sn/soru`
                    : 'Süre girilmedi'}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Net Gelişim Listesi */}
      {filteredSortedExams.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[#1f2633] dark:bg-[#11161f]">
          <TrendingUp className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {sortedExams.length === 0
              ? 'Henüz kayıtlı deneme sınavı yok. Yukarıdaki düğmeden ilk deneme netlerini girebilirsin.'
              : 'Seçili filtreye uygun deneme kaydı bulunamadı.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSortedExams.map((exam) => {
            const totalQ =
              exam.totalQuestions ??
              exam.dersSonuclari.reduce((sum, r) => sum + r.dogru + r.yanlis + r.bos, 0);
            const paceSec = calculateQuestionPaceSec(exam.durationMin, totalQ);
            return (
              <article
                key={exam.id}
                className="tc-glass-panel rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-400">
                      {exam.isBranchExam
                        ? `Branş Denemesi · ${exam.branchSubject || exam.dersSonuclari[0]?.dersAdi || exam.sinavTipi}`
                        : exam.sinavTipi}{' '}
                      · {exam.tarih}
                      {exam.durationMin ? ` · ${exam.durationMin} dk` : ''}
                      {paceSec !== null ? ` · ${paceSec} sn/soru` : ''}
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {exam.sinavAdi}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {exam.toplamNet} Net
                    </span>
                    <GlassActionButton
                      variant="secondary"
                      iconOnly
                      onClick={() => onDeleteExam(exam.id)}
                      aria-label={`${exam.sinavAdi} sınavını sil`}
                    >
                      <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                    </GlassActionButton>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {exam.dersSonuclari.map((s) => (
                    <div
                      key={s.dersAdi}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
                        <span>{s.dersAdi}</span>
                        <span className="font-mono-tabular text-sky-800 dark:text-sky-300">
                          {s.net} Net
                        </span>
                      </div>
                      <p className="mt-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {s.dogru}D · {s.yanlis}Y · {s.bos}B
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface MistakeBoxSectionProps {
  cards: MistakeCard[];
  examEvents?: ExamCalendarEvent[];
  userUid?: string;
  hasActiveAiProvider?: boolean;
  onAddCard: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    zorlukSeviyesi?: MistakeDifficulty;
    ipucu?: string | null;
    notMetni: string;
    gorselUrl?: string | null;
  }) => MistakeCard | void;
  onExtractFromMedia?: (params: {
    mediaMimeType?: string | null;
    mediaBase64?: string | null;
    hintText?: string;
    fileName?: string;
  }) => Promise<MistakeExtractionResult>;
  onAdvanceStage: (cardId: string) => void;
  onReviewSM2?: (cardId: string, quality: 1 | 3 | 5) => Promise<unknown>;
  onUpdateCardFields?: (cardId: string, updates: Partial<MistakeCard>) => void;
  onDeleteCard: (cardId: string) => void;
  onScheduleReview: (cardId: string) => Promise<void>;
  onGenerateMiniQuiz?: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  onBoostSubjectBlock?: (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => Promise<void>;
}

const DIFFICULTY_LABELS: Record<MistakeDifficulty, string> = {
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor',
};

export function MistakeBoxSection({
  cards,
  examEvents = [],
  userUid = 'local-user',
  hasActiveAiProvider = false,
  onAddCard,
  onExtractFromMedia,
  onAdvanceStage,
  onReviewSM2,
  onUpdateCardFields,
  onDeleteCard,
  onScheduleReview,
  onGenerateMiniQuiz,
  onBoostSubjectBlock,
}: MistakeBoxSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [showTempoModal, setShowTempoModal] = useState(false);
  const [showAudioReview, setShowAudioReview] = useState(false);
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [konu, setKonu] = useState('');
  const [hataNedeni, setHataNedeni] = useState<MistakeReason>('dikkat_hatasi');
  const [zorlukSeviyesi, setZorlukSeviyesi] = useState<MistakeDifficulty>('orta');
  const [ipucu, setIpucu] = useState('');
  const [notMetni, setNotMetni] = useState('');
  const [gorselUrl, setGorselUrl] = useState<string | null>(null);
  const [pickedImageFile, setPickedImageFile] = useState<File | null>(null);
  const [pickedMimeType, setPickedMimeType] = useState<string | null>(null);
  const [pickedBase64, setPickedBase64] = useState<string | null>(null);
  const [pickedFileName, setPickedFileName] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [extractFeedback, setExtractFeedback] = useState<string | null>(null);
  const [isExtractingAi, setIsExtractingAi] = useState(false);
  const [failedImageFile, setFailedImageFile] = useState<File | null>(null);
  const [isSubmittingCard, setIsSubmittingCard] = useState(false);
  const [schedulingCardId, setSchedulingCardId] = useState<string | null>(null);
  const [sm2BusyCardId, setSm2BusyCardId] = useState<string | null>(null);
  const [activeQuizCard, setActiveQuizCard] = useState<MistakeCard | null>(null);
  const [revealedHintIds, setRevealedHintIds] = useState<Record<string, boolean>>({});
  const [revealedSolutionIds, setRevealedSolutionIds] = useState<Record<string, boolean>>({});
  const cardLockRef = useRef(false);
  const scheduleLockRef = useRef(false);
  const extractLockRef = useRef(false);
  const latestImagePickIdRef = useRef(0);

  const dueCount = useMemo(
    () => cards.filter((c) => isMistakeReviewDue(c)).length,
    [cards]
  );
  const masteredCount = useMemo(
    () => cards.filter((c) => c.stage >= 3).length,
    [cards]
  );

  const processImageFile = (file: File) => {
    setFormError(null);
    setExtractFeedback(null);
    const check = validatePickedFile(file, {
      allowedMimePrefixes: ['image/'],
      maxBytes: 1_200_000,
      invalidTypeMessage: 'Yalnızca görsel dosyaları (PNG, JPEG, WebP) yükleyebilirsiniz.',
      oversizeMessage: 'Soru görseli en fazla 1.2 MB olabilir.',
    });
    if (!check.ok) {
      setFailedImageFile(null);
      setFormError(check.error ?? 'Görsel dosyası seçilemedi.');
      return;
    }
    const pickId = (latestImagePickIdRef.current += 1);
    readFileAsDataUrlWithRetry(file, {
      onSuccess: (dataUrl) => {
        if (latestImagePickIdRef.current !== pickId) return;
        const commaIdx = dataUrl.indexOf(',');
        const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        setFailedImageFile(null);
        setPickedImageFile(file);
        setGorselUrl(dataUrl);
        setPickedMimeType(file.type || 'image/png');
        setPickedBase64(b64 || null);
        setPickedFileName(file.name);
        void compressMistakeImageFile(file).then((compressed) => {
          if (compressed && latestImagePickIdRef.current === pickId) {
            setGorselUrl(compressed);
          }
        });
      },
      onFailure: (failure) => {
        setFailedImageFile(failure.file);
        setFormError(failure.message);
      },
    });
  };

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processImageFile(file);
    e.target.value = '';
  };

  const handleExtractWithAi = async () => {
    if (!onExtractFromMedia || extractLockRef.current || isExtractingAi) return;
    if (!pickedBase64 && !konu.trim() && !notMetni.trim()) {
      setFormError('Önce soru fotoğrafı yükle veya konu/not alanına kısa bir ipucu yaz.');
      return;
    }
    setFormError(null);
    setExtractFeedback(null);
    extractLockRef.current = true;
    setIsExtractingAi(true);
    try {
      const result = await onExtractFromMedia({
        mediaMimeType: pickedMimeType,
        mediaBase64: pickedBase64,
        hintText: `${dersAdi} ${konu} ${notMetni}`.trim(),
        fileName: pickedFileName || undefined,
      });
      setDersAdi(result.dersAdi);
      setKonu(result.konu);
      setHataNedeni(result.hataNedeni);
      setZorlukSeviyesi(result.zorlukSeviyesi);
      setIpucu(result.ipucu);
      setNotMetni(result.notMetni);
      setExtractFeedback(
        result.matchedTopicLabel
          ? `Otomatik analiz tamamlandı (${result.source === 'ai' ? 'AI' : 'Yerel Analiz'}): Müfredat eşleşmesi → "${result.matchedTopicLabel}". Kaydettiğinde "Tekrar Gerekli" olarak işaretlenir.`
          : `Otomatik analiz tamamlandı (${result.source === 'ai' ? 'AI' : 'Yerel Analiz'}): Konu, zorluk ve aşamalı ipucu dolduruldu.`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Soru görseli analiz edilemedi.');
    } finally {
      extractLockRef.current = false;
      setIsExtractingAi(false);
    }
  };

  const submitCard = (openTwinAfter: boolean) => {
    if (cardLockRef.current || isSubmittingCard) return;
    setFormError(null);
    if (!konu.trim() || !notMetni.trim()) {
      setFormError('Konu adı ve kısa çözüm notu gereklidir.');
      return;
    }
    cardLockRef.current = true;
    setIsSubmittingCard(true);
    const submittedFile = pickedImageFile;
    const submittedBase64 = pickedBase64 ?? undefined;
    const submittedMime = pickedMimeType ?? undefined;
    const submittedSubject = dersAdi;
    const submittedTopic = konu;
    const submittedNote = notMetni;

    try {
      const created = onAddCard({
        dersAdi,
        konu,
        hataNedeni,
        zorlukSeviyesi,
        ipucu: ipucu.trim() || null,
        notMetni,
        gorselUrl,
      });

      if (created && onUpdateCardFields) {
        if (submittedFile) {
          void uploadMistakeImageToStorage({ file: submittedFile, userId: userUid })
            .then((up) => {
              if (up.publicUrl) {
                onUpdateCardFields(created.id, { gorselUrl: up.publicUrl });
              }
            })
            .catch(() => undefined);
        }
        void callTwinQuestionAi({
          subject: submittedSubject,
          topic: submittedTopic,
          noteText: submittedNote,
          imageBase64: submittedBase64,
          mimeType: submittedMime,
        })
          .then((twin) => {
            onUpdateCardFields(created.id, {
              ocrText: twin.ocrText,
              solutionSteps: twin.solutionSteps,
              twinQuestion: twin.twinQuestion,
            });
          })
          .catch(() => undefined);
      }

      setKonu('');
      setIpucu('');
      setNotMetni('');
      setZorlukSeviyesi('orta');
      setGorselUrl(null);
      setPickedImageFile(null);
      setPickedMimeType(null);
      setPickedBase64(null);
      setPickedFileName('');
      setExtractFeedback(null);
      setShowForm(false);

      if (openTwinAfter && created) {
        setActiveQuizCard(created);
      }
    } finally {
      window.setTimeout(() => {
        cardLockRef.current = false;
        setIsSubmittingCard(false);
      }, 150);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCard(false);
  };

  const handleScheduleSafe = async (cardId: string) => {
    if (scheduleLockRef.current || schedulingCardId !== null) return;
    scheduleLockRef.current = true;
    setSchedulingCardId(cardId);
    try {
      await onScheduleReview(cardId);
    } finally {
      scheduleLockRef.current = false;
      setSchedulingCardId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Yanlış Soru Kutusu & 3–7–21 Gün Aralıklı Tekrar
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Yapamadığın soruları hata türüyle sakla; 3., 7. ve 21. günlerde tek tıkla programına 25 dk tekrar bloğu ekle.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassActionButton
            variant="secondary"
            size="md"
            data-testid="open-audio-review-btn"
            onClick={() => setShowAudioReview(true)}
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            Sesli Tekrar
          </GlassActionButton>
          <GlassActionButton
            variant="sky"
            size="md"
            data-testid="open-mistake-tempo-btn"
            onClick={() => setShowTempoModal(true)}
          >
            <Timer className="h-4 w-4" aria-hidden="true" />
            Tempo &amp; Turlama Provası
          </GlassActionButton>
          <GlassActionButton
            variant="primary"
            size="md"
            data-testid="quick-photo-mistake-btn"
            onClick={() => setShowForm((v) => !v)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showForm ? 'Formu Kapat' : 'Yanlış Soru / Foto Ekle'}
          </GlassActionButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-3">
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bugün Tekrarı Gelen
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-amber-700 dark:text-amber-400">
            {dueCount}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Toplam Soru Kartı
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {cards.length}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pekiştirilen Konular
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {masteredCount}
          </p>
        </div>
      </div>

      {onReviewSM2 && (
        <SpacedRepetitionQueue
          cards={cards}
          examEvents={examEvents}
          onReviewSM2={onReviewSM2}
          onOpenTwinQuiz={(card) => setActiveQuizCard(card)}
        />
      )}

      {showForm && (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="tc-glass-panel overflow-hidden rounded-2xl"
        >
          <div className="h-[2px] w-full bg-amber-500" aria-hidden="true" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="mistake-subject"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Ders
                </label>
                <select
                  id="mistake-subject"
                  value={dersAdi}
                  onChange={(e) => setDersAdi(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="Matematik">Matematik</option>
                  <option value="Fizik">Fizik</option>
                  <option value="Kimya">Kimya</option>
                  <option value="Biyoloji">Biyoloji</option>
                  <option value="Türkçe">Türkçe</option>
                  <option value="Tarih">Tarih</option>
                  <option value="Coğrafya">Coğrafya</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="mistake-topic"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Konu Başlığı
                </label>
                <input
                  id="mistake-topic"
                  type="text"
                  value={konu}
                  onChange={(e) => setKonu(e.target.value)}
                  placeholder="Örn: İnce Kenarlı Mercek"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="mistake-reason"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Hata Nedeni
                </label>
                <select
                  id="mistake-reason"
                  value={hataNedeni}
                  onChange={(e) => setHataNedeni(e.target.value as MistakeReason)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  {Object.entries(MISTAKE_REASON_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label
                  htmlFor="mistake-difficulty"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Zorluk Seviyesi
                </label>
                <select
                  id="mistake-difficulty"
                  value={zorlukSeviyesi}
                  onChange={(e) => setZorlukSeviyesi(e.target.value as MistakeDifficulty)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="kolay">Kolay</option>
                  <option value="orta">Orta</option>
                  <option value="zor">Zor</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="mistake-hint"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  İlk Adım İpucu (Önce Gösterilecek)
                </label>
                <input
                  id="mistake-hint"
                  type="text"
                  value={ipucu}
                  onChange={(e) => setIpucu(e.target.value)}
                  placeholder="Örn: İşaret tablosunda çift katlı kök kontrolünü unutma"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="mistake-note"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Doğru Çözüm / Kendine Not
              </label>
              <textarea
                id="mistake-note"
                rows={2}
                value={notMetni}
                onChange={(e) => setNotMetni(e.target.value)}
                placeholder="Neyi gözden kaçırdığını ve bir dahaki sefere neye dikkat edeceğini kısaca yaz..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              />
            </div>

            {gorselUrl && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                <img
                  src={gorselUrl}
                  alt="Yüklenen soru fotoğrafı önizlemesi"
                  className="max-h-40 w-full rounded-lg object-contain"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="truncate">{pickedFileName || 'Soru görseli hazır'}</span>
                  <GlassInteractiveButton
                    onClick={() => {
                      latestImagePickIdRef.current += 1;
                      setGorselUrl(null);
                      setPickedImageFile(null);
                      setPickedMimeType(null);
                      setPickedBase64(null);
                      setPickedFileName('');
                      setExtractFeedback(null);
                    }}
                    contentClassName="relative z-10 inline-flex items-center"
                    className="rounded-lg px-2 py-1 font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/35"
                  >
                    Fotoğrafı Kaldır
                  </GlassInteractiveButton>
                </div>
              </div>
            )}

            {extractFeedback && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200"
              >
                {extractFeedback}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="tc-glass-btn tc-glass-btn-secondary tc-glass-sheen inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold">
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {gorselUrl ? 'Fotoğraf Değiştir' : 'Soru Fotoğrafı Yükle / Çek'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImagePick}
                    className="sr-only"
                  />
                </label>

                {onExtractFromMedia && (
                  <GlassActionButton
                    variant="sky"
                    size="md"
                    disabled={isExtractingAi}
                    onClick={() => void handleExtractWithAi()}
                  >
                    {isExtractingAi ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {isExtractingAi ? 'Analiz Ediliyor...' : 'AI ile Konu & İpucu Çıkar'}
                  </GlassActionButton>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GlassActionButton
                  type="submit"
                  variant="secondary"
                  size="md"
                  disabled={isSubmittingCard}
                >
                  {isSubmittingCard && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {isSubmittingCard ? 'Kaydediliyor...' : 'Yanlış Kutusuna Kaydet'}
                </GlassActionButton>

                <GlassActionButton
                  type="button"
                  variant="primary"
                  size="md"
                  data-testid="save-and-twin-quiz-btn"
                  disabled={isSubmittingCard}
                  onClick={() => submitCard(true)}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Kaydet &amp; İkiz Soru Çöz
                </GlassActionButton>
              </div>
            </div>
            {formError && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
                role="alert"
              >
                <span>{formError}</span>
                {failedImageFile && (
                  <GlassActionButton
                    variant="danger"
                    size="xs"
                    onClick={() => processImageFile(failedImageFile)}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Tekrar Dene
                  </GlassActionButton>
                )}
              </div>
            )}
          </div>
        </form>
      )}

      {cards.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[#1f2633] dark:bg-[#11161f]">
          <RotateCcw className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Yanlış Soru Kutun şu an boş. Denemelerde kaçırdığın soruları ekleyerek kalıcı öğrenme döngüsü başlatabilirsin.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cards.map((card) => {
            const due = isMistakeReviewDue(card);
            const showHint = Boolean(revealedHintIds[card.id]);
            const showSolution = Boolean(revealedSolutionIds[card.id]);
            const diffLabel = card.zorlukSeviyesi ? DIFFICULTY_LABELS[card.zorlukSeviyesi] : 'Orta';
            const cardHint =
              card.ipucu?.trim() ||
              `${card.konu} için ana formülü veya soru kökündeki sınırlayıcı ifadeyi önce kontrol et.`;

            return (
              <article
                key={card.id}
                className={`tc-glass-panel rounded-2xl p-5 space-y-3 ${
                  due
                    ? 'border-amber-300 dark:border-amber-500/45'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-sky-800 dark:text-sky-400">{card.dersAdi}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {MISTAKE_REASON_LABELS[card.hataNedeni]}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                          card.zorlukSeviyesi === 'zor'
                            ? 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200'
                            : card.zorlukSeviyesi === 'kolay'
                            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-slate-200 text-slate-800 dark:bg-[#1f2633] dark:text-slate-200'
                        }`}
                      >
                        {diffLabel}
                      </span>
                      {due && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          Tekrarı Geldi
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
                      {card.konu}
                    </h3>
                  </div>
                  <GlassActionButton
                    variant="secondary"
                    iconOnly
                    onClick={() => onDeleteCard(card.id)}
                    aria-label={`${card.konu} kartını sil`}
                  >
                    <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </GlassActionButton>
                </div>

                {card.gorselUrl && (
                  <img
                    src={card.gorselUrl}
                    alt={`${card.dersAdi} soru notu`}
                    className="max-h-40 w-full rounded-lg border border-slate-200 object-contain dark:border-[#1f2633]"
                  />
                )}

                <div className="flex flex-wrap gap-2">
                  <GlassActionButton
                    variant={showHint ? 'primary' : 'secondary'}
                    size="sm"
                    aria-expanded={showHint}
                    onClick={() =>
                      setRevealedHintIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                    }
                  >
                    {showHint ? 'İpucunu Gizle' : 'İpucunu Göster'}
                  </GlassActionButton>
                  <GlassActionButton
                    variant={showSolution ? 'primary' : 'sky'}
                    size="sm"
                    aria-expanded={showSolution}
                    onClick={() =>
                      setRevealedSolutionIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                    }
                  >
                    {showSolution ? 'Çözümü Gizle' : 'Tam Çözümü Göster'}
                  </GlassActionButton>
                </div>

                {showHint && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200">
                    <strong className="font-semibold">İpucu:</strong> {cardHint}
                  </p>
                )}

                {showSolution && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-200">
                    <strong className="font-semibold text-slate-900 dark:text-white">Tam Çözüm:</strong>{' '}
                    {card.notMetni}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-[#1f2633]">
                  <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                    {getMistakeStageLabel(card.stage)} ·{' '}
                    {card.stage < 3
                      ? `Hedef: ${card.nextReviewDate} · EF ${(card.easeFactor ?? 2.5).toFixed(2)}`
                      : 'Tamamlandı'}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    <GlassActionButton
                      variant="sky"
                      size="sm"
                      onClick={() => setActiveQuizCard(card)}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      İkiz Soru &amp; Quiz
                    </GlassActionButton>
                    {card.stage < 3 && (
                      <>
                        <GlassActionButton
                          variant="secondary"
                          size="sm"
                          disabled={schedulingCardId === card.id}
                          onClick={() => void handleScheduleSafe(card.id)}
                        >
                          {schedulingCardId === card.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Programa Ekle (25 dk)
                        </GlassActionButton>
                        {!onReviewSM2 && (
                          <GlassActionButton
                            variant="emerald"
                            size="sm"
                            onClick={() => onAdvanceStage(card.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Tekrarı Tamamla
                          </GlassActionButton>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {onReviewSM2 && card.stage < 3 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      SM-2 Tekrar Puanı:
                    </span>
                    <RecallQualityButtons
                      disabled={sm2BusyCardId === card.id}
                      onSelect={(quality) => {
                        setSm2BusyCardId(card.id);
                        void onReviewSM2(card.id, quality).finally(() => setSm2BusyCardId(null));
                      }}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {activeQuizCard && (
        <TwinQuestionQuizModal
          card={activeQuizCard}
          hasActiveAiProvider={hasActiveAiProvider}
          onSaveTwinFields={(cardId, updates) => onUpdateCardFields?.(cardId, updates)}
          onReviewSM2={onReviewSM2}
          onGenerateMiniQuiz={onGenerateMiniQuiz}
          onClose={() => setActiveQuizCard(null)}
        />
      )}

      <AudioReviewPlayerModal
        isOpen={showAudioReview}
        onClose={() => setShowAudioReview(false)}
        mistakeCards={cards}
      />

      {showTempoModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sınav Temposu ve Turlama Simülatörü"
            onClick={() => setShowTempoModal(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#1f2633]">
              <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Yanlış Kutusu · Tempo &amp; Turlama Provası
              </p>
              <GlassActionButton
                variant="secondary"
                iconOnly
                aria-label="Tempo simülatörünü kapat"
                onClick={() => setShowTempoModal(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>
            <ExamTempoSimulator
              cards={cards}
              userUid={userUid}
              onBoostSubjectBlock={onBoostSubjectBlock}
              compact
            />
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}

interface CurriculumProgressSectionProps {
  statusMap: Record<string, CurriculumTopicStatus>;
  sinifDuzeyi?: string;
  hedefSinav?: string;
  onUpdateStatus: (topicId: string, status: CurriculumTopicStatus) => void;
  onAddTopicBlock: (dersAdi: string, konu: string) => Promise<void>;
}

export function CurriculumProgressSection({
  statusMap,
  sinifDuzeyi,
  hedefSinav,
  onUpdateStatus,
  onAddTopicBlock,
}: CurriculumProgressSectionProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('Tümü');
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [addingTopicId, setAddingTopicId] = useState<string | null>(null);
  const [topicActionError, setTopicActionError] = useState<string | null>(null);

  const track = useMemo(
    () => getCurriculumCatalogForProfile(sinifDuzeyi, hedefSinav),
    [hedefSinav, sinifDuzeyi]
  );

  const activeCatalog = showAllTracks ? CURRICULUM_CATALOG : track.topics;

  const subjects = useMemo(
    () => ['Tümü', ...Array.from(new Set(activeCatalog.map((t) => t.dersAdi)))],
    [activeCatalog]
  );
  const progress = useMemo(
    () => computeCurriculumProgress(activeCatalog, statusMap),
    [activeCatalog, statusMap]
  );

  const visibleTopics = useMemo(
    () =>
      subjectFilter === 'Tümü'
        ? activeCatalog
        : activeCatalog.filter((t) => t.dersAdi === subjectFilter),
    [activeCatalog, subjectFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Müfredat Konu İlerleme Haritası · {showAllTracks ? 'Tüm Gruplar' : track.trackLabel}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Profiline uygun sınav grubundaki konuları işaretle ve eksik konular için programa odak bloğu ekle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassSegmentedControl<'track' | 'all'>
            ariaLabel="Müfredat kapsamı"
            roleMode="group"
            size="sm"
            value={showAllTracks ? 'all' : 'track'}
            onChange={(mode) => {
              setShowAllTracks(mode === 'all');
              setSubjectFilter('Tümü');
            }}
            options={[
              { id: 'track', label: `Alanıma Uygun (${track.topics.length})` },
              { id: 'all', label: `Tüm Müfredat (${CURRICULUM_CATALOG.length})` },
            ]}
          />

          <label htmlFor="curriculum-filter" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Ders:
          </label>
          <select
            id="curriculum-filter"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
          >
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* İlerleme Özeti */}
      <div className="tc-glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
            <Layers className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Genel Müfredat Tamamlanma
          </span>
          <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
            {progress.completedCount} / {progress.totalTopics} konu (%{progress.completionPct}) ·{' '}
            {progress.reviewNeededCount} tekrar gerekli
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
          <div
            className="h-full rounded-full bg-sky-600 transition-all"
            style={{ width: `${progress.completionPct}%` }}
          />
        </div>
      </div>

      {topicActionError && (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {topicActionError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {visibleTopics.map((topic) => {
          const st = statusMap[topic.id] ?? 'baslanmadi';
          return (
            <div
              key={topic.id}
              className="tc-glass-panel flex flex-col justify-between gap-3 rounded-2xl p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-sky-800 dark:text-sky-400">
                    {topic.dersAdi} · {topic.sinavGrubu}
                  </span>
                </div>
                <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {topic.konu}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label={`${topic.konu} durum seçimi`}
                  value={st}
                  onChange={(e) =>
                    onUpdateStatus(topic.id, e.target.value as CurriculumTopicStatus)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="baslanmadi">Başlanmadı</option>
                  <option value="calisiliyor">Çalışılıyor</option>
                  <option value="tekrar_gerekli">Tekrar Gerekli</option>
                  <option value="tamamlandi">Tamamlandı</option>
                </select>

                <GlassActionButton
                  variant="secondary"
                  size="sm"
                  disabled={addingTopicId === topic.id}
                  onClick={() => {
                    if (addingTopicId) return;
                    setTopicActionError(null);
                    setAddingTopicId(topic.id);
                    void onAddTopicBlock(topic.dersAdi, topic.konu)
                      .catch((err) => {
                        setTopicActionError(
                          err instanceof Error ? err.message : 'Konu bloğu programa eklenemedi.'
                        );
                      })
                      .finally(() => setAddingTopicId(null));
                  }}
                >
                  {addingTopicId === topic.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Programa Ekle
                </GlassActionButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
