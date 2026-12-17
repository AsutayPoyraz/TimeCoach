// src/components/ExamTempoSimulator.tsx
// Madde 1: Sınav Temposu & Turlama Simülatörü (Bilgi Eksikliği vs Zaman Yönetimi ayrımı)

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FastForward,
  History,
  Play,
  RotateCcw,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { MistakeCard } from '../types/timecoach';
import {
  buildEarlyFinishEvaluationInput,
  buildTempoDeckFromMistakeCards,
  evaluateTempoSimulation,
  readExamTempoHistory,
  saveExamTempoSession,
  type TempoAnswerRecord,
  type TempoQuestionItem,
  type TempoSimulationSession,
} from '../utils/examTempo';
import { formatDateTime24h } from '../utils/timeFormat';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

interface ExamTempoSimulatorProps {
  cards: MistakeCard[];
  userUid?: string;
  onBoostSubjectBlock?: (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => Promise<void>;
  compact?: boolean;
}

type SimulatorPhase = 'idle' | 'running' | 'result';

function formatSecClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function ExamTempoSimulator({
  cards,
  userUid = 'local-user',
  onBoostSubjectBlock,
  compact = false,
}: ExamTempoSimulatorProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('Tümü');
  const [phase, setPhase] = useState<SimulatorPhase>('idle');
  const [deck, setDeck] = useState<TempoQuestionItem[]>([]);
  const [queue, setQueue] = useState<string[]>([]);
  const [tour2Queue, setTour2Queue] = useState<string[]>([]);
  const [currentTour, setCurrentTour] = useState<1 | 2>(1);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [questionElapsedSec, setQuestionElapsedSec] = useState<number>(0);
  const [elapsedByQuestion, setElapsedByQuestion] = useState<Record<string, number>>({});
  const [touredIds, setTouredIds] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<string, TempoAnswerRecord>>({});
  const [latestResult, setLatestResult] = useState<TempoSimulationSession | null>(null);
  const [history, setHistory] = useState<TempoSimulationSession[]>(() =>
    readExamTempoHistory(userUid)
  );
  const [boostBusySubject, setBoostBusySubject] = useState<string | null>(null);
  const [boostNotice, setBoostNotice] = useState<string | null>(null);
  const [boostError, setBoostError] = useState<string | null>(null);
  const boostLockRef = useRef(false);

  useEffect(() => {
    setHistory(readExamTempoHistory(userUid));
  }, [userUid]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      if (c.dersAdi.trim()) set.add(c.dersAdi.trim());
    }
    return ['Tümü', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'))];
  }, [cards]);

  const previewDeck = useMemo(
    () => buildTempoDeckFromMistakeCards(cards, { subjectFilter, limit: 6 }),
    [cards, subjectFilter]
  );

  // Canlı soru sayacı (1 saniyelik adım)
  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => {
      setQuestionElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const currentQuestionId = queue[0] ?? null;
  const currentQuestion = useMemo(
    () => deck.find((q) => q.id === currentQuestionId) ?? null,
    [currentQuestionId, deck]
  );

  const finalizeRun = (
    runDeck: TempoQuestionItem[],
    finalAnswers: Record<string, TempoAnswerRecord>,
    options?: { earlyFinish?: boolean }
  ) => {
    const evalInput = options?.earlyFinish
      ? buildEarlyFinishEvaluationInput({
          deck: runDeck,
          answers: finalAnswers,
          elapsedByQuestion,
          touredIds,
          currentQuestionId,
          questionElapsedSec,
          currentTour,
        })
      : {
          evaluatedDeck: runDeck,
          answers: runDeck.map((q) => {
            const existing = finalAnswers[q.id];
            if (existing) return existing;
            return {
              questionId: q.id,
              dersAdi: q.dersAdi,
              selectedIndex: null,
              isCorrect: false,
              elapsedSec: Math.max(1, elapsedByQuestion[q.id] ?? 1),
              recommendedSec: q.recommendedSec,
              touredOut: Boolean(touredIds[q.id]),
              tourSolved: touredIds[q.id] ? (2 as const) : (1 as const),
            };
          }),
        };

    const session = evaluateTempoSimulation({
      deck: evalInput.evaluatedDeck,
      answers: evalInput.answers,
      subjectFilter,
    });
    const nextHistory = saveExamTempoSession(userUid, session);
    setHistory(nextHistory);
    setLatestResult(session);
    setPhase('result');
  };

  const advanceQueue = (
    nextQueue: string[],
    nextTour2: string[],
    nextAnswers: Record<string, TempoAnswerRecord>
  ) => {
    if (nextQueue.length > 0) {
      setQueue(nextQueue);
      setTour2Queue(nextTour2);
      setSelectedChoice(null);
      setQuestionElapsedSec(0);
      return;
    }
    if (nextTour2.length > 0) {
      setCurrentTour(2);
      setQueue(nextTour2);
      setTour2Queue([]);
      setSelectedChoice(null);
      setQuestionElapsedSec(0);
      return;
    }
    finalizeRun(deck, nextAnswers);
  };

  const handleStart = () => {
    if (previewDeck.length === 0) return;
    setDeck(previewDeck);
    setQueue(previewDeck.map((q) => q.id));
    setTour2Queue([]);
    setCurrentTour(1);
    setSelectedChoice(null);
    setQuestionElapsedSec(0);
    setElapsedByQuestion({});
    setTouredIds({});
    setAnswers({});
    setLatestResult(null);
    setBoostNotice(null);
    setBoostError(null);
    setPhase('running');
  };

  const handleCommitAnswer = (leaveBlank = false) => {
    if (!currentQuestion) return;
    const totalSpent =
      (elapsedByQuestion[currentQuestion.id] ?? 0) + Math.max(1, questionElapsedSec);
    const chosen = leaveBlank ? null : selectedChoice;
    const isCorrect = chosen !== null && chosen === currentQuestion.correctIndex;
    const nextRecord: TempoAnswerRecord = {
      questionId: currentQuestion.id,
      dersAdi: currentQuestion.dersAdi,
      selectedIndex: chosen,
      isCorrect,
      elapsedSec: totalSpent,
      recommendedSec: currentQuestion.recommendedSec,
      touredOut: Boolean(touredIds[currentQuestion.id]),
      tourSolved: currentTour,
    };

    const nextAnswers = {
      ...answers,
      [currentQuestion.id]: nextRecord,
    };
    setAnswers(nextAnswers);
    setElapsedByQuestion((prev) => ({ ...prev, [currentQuestion.id]: totalSpent }));
    advanceQueue(queue.slice(1), tour2Queue, nextAnswers);
  };

  const handleTourSkip = () => {
    if (!currentQuestion || currentTour !== 1) return;
    const spentSoFar =
      (elapsedByQuestion[currentQuestion.id] ?? 0) + Math.max(1, questionElapsedSec);
    setElapsedByQuestion((prev) => ({ ...prev, [currentQuestion.id]: spentSoFar }));
    setTouredIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
    const nextTour2 = [...tour2Queue, currentQuestion.id];
    advanceQueue(queue.slice(1), nextTour2, answers);
  };

  const handleBoostSubject = async (dersAdi: string, bottleneckLabel: string) => {
    if (!onBoostSubjectBlock || boostLockRef.current) return;
    boostLockRef.current = true;
    setBoostBusySubject(dersAdi);
    setBoostError(null);
    setBoostNotice(null);
    try {
      await onBoostSubjectBlock(dersAdi, {
        konuNotu: `Tempo Simülatörü Telafisi (${bottleneckLabel})`,
        sureDk: 40,
      });
      setBoostNotice(`${dersAdi} için 40 dk tempo/tekrar bloğu programına eklendi.`);
    } catch (err) {
      setBoostError(err instanceof Error ? err.message : 'Çalışma bloğu eklenemedi.');
    } finally {
      boostLockRef.current = false;
      setBoostBusySubject(null);
    }
  };

  const bottleneckBadge = (kind: string) => {
    if (kind === 'zaman_yonetimi') {
      return {
        label: 'Zaman Yönetimi Darboğazı',
        cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
      };
    }
    if (kind === 'bilgi_eksigi') {
      return {
        label: 'Bilgi / Kavram Eksikliği',
        cls: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
      };
    }
    if (kind === 'karma') {
      return {
        label: 'Karma (Süre + Bilgi)',
        cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
      };
    }
    return {
      label: 'Dengeli / Güçlü Tempo',
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  };

  return (
    <section
      aria-label="Sınav Temposu ve Turlama Simülatörü"
      data-testid="exam-tempo-simulator"
      className={`tc-glass-panel rounded-2xl ${compact ? 'p-4 space-y-4' : 'p-5 space-y-5'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            <Timer className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Sınav Temposu &amp; Turlama Simülatörü
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Yanlış kutusundaki sorularla süreli mini sınav provası yap; net kaybının{' '}
            <strong className="text-slate-900 dark:text-white">bilgi eksikliğinden</strong> mi yoksa{' '}
            <strong className="text-slate-900 dark:text-white">soruda fazla zaman harcamaktan</strong> mı kaynaklandığını gör.
          </p>
        </div>

        {phase === 'running' && (
          <GlassActionButton
            variant="secondary"
            size="sm"
            onClick={() => finalizeRun(deck, answers, { earlyFinish: true })}
          >
            Provayı Bitir
          </GlassActionButton>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
          Tempo simülatörünü başlatmak için önce Yanlış Kutusu sekmesinde en az 1 soru kartı eklemelisin.
        </div>
      ) : phase === 'idle' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="space-y-1.5">
              <label
                htmlFor="tempo-subject-filter"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
              >
                Ders Kapsamı Seç
              </label>
              <select
                id="tempo-subject-filter"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
              >
                {availableSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#252d3d] dark:bg-[#11161f]">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Deste: </span>
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {previewDeck.length} Soru
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#252d3d] dark:bg-[#11161f]">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Hedef Süre: </span>
                <strong className="font-mono-tabular text-sky-800 dark:text-sky-300">
                  {formatSecClock(previewDeck.reduce((s, q) => s + q.recommendedSec, 0))}
                </strong>
              </div>
              <GlassActionButton
                variant="primary"
                size="md"
                data-testid="start-tempo-sim-btn"
                disabled={previewDeck.length === 0}
                onClick={handleStart}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Tempo Provasını Başlat
              </GlassActionButton>
            </div>
          </div>

          <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-[#0e1f33] dark:text-sky-100">
            <strong>Turlama Kuralı:</strong> 1. Turda bir soruda hedef süreyi aşmaya başlarsan{' '}
            <strong>&quot;Turla (2. Tura Bırak)&quot;</strong> butonuna bas; kolay soruları garantileyip 2. turda geri dönerek net kurtarabilirsin.
          </div>
        </div>
      ) : phase === 'running' && currentQuestion ? (
        (() => {
          const totalForThisQ =
            (elapsedByQuestion[currentQuestion.id] ?? 0) + questionElapsedSec;
          const pacePct = Math.min(
            100,
            Math.round((totalForThisQ / currentQuestion.recommendedSec) * 100)
          );
          const isOverPace = totalForThisQ >= Math.round(currentQuestion.recommendedSec * 0.75);

          return (
            <div
              data-testid="tempo-active-question"
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-4 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-bold ${
                      currentTour === 1
                        ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300'
                        : 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                    }`}
                  >
                    {currentTour === 1 ? 'Tur 1 · İlk Tarama' : 'Tur 2 · Turlanan Sorular'}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {currentQuestion.dersAdi} · {currentQuestion.konu}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    Kalan Sıra: {queue.length + tour2Queue.length}
                  </span>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                    isOverPace
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                      : 'bg-white text-slate-900 dark:bg-[#11161f] dark:text-slate-100'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatSecClock(totalForThisQ)}</span>
                  <span className="text-[11px] font-normal opacity-75">
                    / hedef {formatSecClock(currentQuestion.recommendedSec)}
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isOverPace ? 'bg-amber-500' : 'bg-sky-600'
                  }`}
                  style={{ width: `${pacePct}%` }}
                />
              </div>

              {isOverPace && currentTour === 1 && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Turlama eşiğine yaklaştın: Soruda takıldıysan 2. tura bırakarak zaman kazanabilirsin.
                </p>
              )}

              <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                {currentQuestion.prompt}
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {currentQuestion.options.map((opt, idx) => {
                  const selected = selectedChoice === idx;
                  const letter = ['A', 'B', 'C', 'D'][idx] ?? String(idx + 1);
                  return (
                    <GlassInteractiveButton
                      key={`${currentQuestion.id}-opt-${idx}`}
                      onClick={() => setSelectedChoice(idx)}
                      aria-pressed={selected}
                      contentClassName="relative z-10 flex w-full items-start gap-2.5 text-left"
                      className={`rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
                        selected
                          ? 'border-sky-600 bg-sky-100/80 text-slate-950 font-semibold dark:border-sky-400 dark:bg-sky-950/60 dark:text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200'
                      }`}
                    >
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 font-mono-tabular text-[11px] font-bold text-slate-800 dark:bg-[#1f2633] dark:text-slate-200">
                        {letter}
                      </span>
                      <span className="leading-relaxed">{opt}</span>
                    </GlassInteractiveButton>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-[#1f2633]">
                <div className="flex flex-wrap items-center gap-2">
                  {currentTour === 1 && (
                    <GlassActionButton
                      variant="secondary"
                      size="md"
                      data-testid="tempo-tour-skip-btn"
                      onClick={handleTourSkip}
                    >
                      <FastForward className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      Turla (2. Tura Bırak)
                    </GlassActionButton>
                  )}
                  <GlassActionButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCommitAnswer(true)}
                  >
                    Boş Bırak &amp; Geç
                  </GlassActionButton>
                </div>

                <GlassActionButton
                  variant="primary"
                  size="md"
                  data-testid="tempo-submit-answer-btn"
                  disabled={selectedChoice === null}
                  onClick={() => handleCommitAnswer(false)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Cevabı Onayla &amp; İlerle
                </GlassActionButton>
              </div>
            </div>
          );
        })()
      ) : latestResult ? (
        <div data-testid="tempo-result-summary" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                bottleneckBadge(latestResult.overallBottleneck).cls
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              {bottleneckBadge(latestResult.overallBottleneck).label}
            </span>

            <GlassActionButton
              variant="secondary"
              size="sm"
              onClick={() => setPhase('idle')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Yeni Prova Başlat
            </GlassActionButton>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Simüle Net</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-800 dark:text-sky-300">
                {latestResult.netScore} Net
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Dağılım</p>
              <p className="mt-1 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                {latestResult.correctCount}D · {latestResult.wrongCount}Y · {latestResult.blankCount}B
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Harcanan / Hedef</p>
              <p className="mt-1 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                {formatSecClock(latestResult.totalDurationSec)} /{' '}
                {formatSecClock(latestResult.targetDurationSec)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Turlama Kazanımı</p>
              <p className="mt-1 font-mono-tabular text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {latestResult.touredRecoveredCount} / {latestResult.touredCount} Kurtarıldı
              </p>
            </div>
          </div>

          <p className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs leading-relaxed text-slate-800 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-200">
            {latestResult.summaryMessage}
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {latestResult.subjectDiagnostics.map((diag) => {
              const badge = bottleneckBadge(diag.primaryBottleneck);
              return (
                <div
                  key={diag.dersAdi}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 dark:border-[#252d3d] dark:bg-[#11161f]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {diag.dersAdi}
                    </span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                    {diag.correctCount}D / {diag.wrongCount}Y · Ort: {diag.avgSecPerQuestion} sn (Hedef{' '}
                    {diag.recommendedAvgSec} sn)
                  </p>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {diag.recommendation}
                  </p>
                  {onBoostSubjectBlock && diag.primaryBottleneck !== 'dengeli' && (
                    <GlassActionButton
                      variant="secondary"
                      size="xs"
                      disabled={boostBusySubject === diag.dersAdi}
                      onClick={() => void handleBoostSubject(diag.dersAdi, badge.label)}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {boostBusySubject === diag.dersAdi
                        ? 'Ekleniyor...'
                        : `+40 dk ${diag.dersAdi} Bloğu Planla`}
                    </GlassActionButton>
                  )}
                </div>
              );
            })}
          </div>

          {boostError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {boostError}
            </p>
          )}
          {boostNotice && (
            <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {boostNotice}
            </p>
          )}
        </div>
      ) : null}

      {history.length > 0 && phase !== 'running' && (
        <div className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-[#1f2633]">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <History className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Son Tempo &amp; Turlama Provaları ({history.length})
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 3).map((item) => {
              const b = bottleneckBadge(item.overallBottleneck);
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.subjectFilter} · {item.netScore} Net
                    </span>
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                      {formatDateTime24h(item.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                      {b.label}
                    </span>
                    <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                      Turlama: +{item.touredRecoveredCount}/{item.touredCount}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
