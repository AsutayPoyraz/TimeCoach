// src/components/StudentPack8Tools.tsx
// Öğrenci ve ortak yeni özellikler:
// #1 Tekrar Karalama Alanı & "Çözümü Gizle" Modu (MistakeScratchpadCard)
// #2 Turlama Tekniği & İnatçı Soru Maliyeti Analizi (TouringStrategySimulatorCard)
// #3 2 Dakikalık Sınav Kaygısı Freni (ExamAnxietyBrakeCard)
// #4 Çalışma Verimi Karşılaştırması: Net / Saat (StudyEfficiencyNetPerHourCard)
// #7 Okul Sınav Takvimi (.ics) İçe Aktarma (IcsCalendarImportCard)

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Eraser,
  Eye,
  EyeOff,
  FileUp,
  HeartPulse,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Undo2,
  Wind,
} from 'lucide-react';
import type {
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach';
import { formatMmSs } from '../utils/featurePack11';
import {
  ANXIETY_GROUNDING_STEPS,
  computeStudyEfficiencyBySubject,
  computeTouringStrategySimulation,
  parseIcsEvents,
  resolveBreathingPhaseAtElapsed,
  selectScratchpadQueue,
  type ParsedIcsEvent,
} from '../utils/featurePack8';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

// ===========================================================================
// #1 Tekrar Karalama Alanı & "Çözümü Gizle" Modu
// ===========================================================================

interface Stroke {
  color: string;
  points: Array<{ x: number; y: number }>;
}

export function MistakeScratchpadCard({
  cards,
  onReviewSM2,
  onAdvanceStage,
}: {
  cards: MistakeCard[];
  onReviewSM2?: (cardId: string, quality: 1 | 3 | 5) => Promise<unknown>;
  onAdvanceStage?: (cardId: string) => void;
}) {
  const queue = useMemo(() => selectScratchpadQueue(cards), [cards]);
  const [selectedId, setSelectedId] = useState<string>(() => queue[0]?.id ?? '');
  const [hideSolution, setHideSolution] = useState(true);
  const [penColor, setPenColor] = useState<'#0284c7' | '#dc2626' | '#16a34a'>('#0284c7');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<Stroke | null>(null);

  useEffect(() => {
    if (queue.length > 0 && !queue.some((c) => c.id === selectedId)) {
      setSelectedId(queue[0].id);
    }
  }, [queue, selectedId]);

  const activeCard = queue.find((c) => c.id === selectedId) ?? queue[0] ?? null;

  const redrawCanvas = (list: Stroke[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    for (const s of list) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i += 1) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    }
  };

  useEffect(() => {
    redrawCanvas(strokes);
  }, [strokes]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // sentetik pointer olaylarında capture desteklenmeyebilir
    }
    drawingRef.current = true;
    const pt = getPoint(e);
    activeStrokeRef.current = { color: penColor, points: [pt] };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = getPoint(e);
    activeStrokeRef.current.points.push(pt);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && activeStrokeRef.current.points.length >= 2) {
      const pts = activeStrokeRef.current.points;
      ctx.strokeStyle = activeStrokeRef.current.color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[pts.length - 2].x, pts[pts.length - 2].y);
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished.points.length >= 2) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleOutcome = async (quality: 1 | 5) => {
    if (!activeCard) return;
    setBusy(true);
    setNotice(null);
    try {
      if (onReviewSM2) {
        await onReviewSM2(activeCard.id, quality);
      } else if (quality === 5 && onAdvanceStage) {
        onAdvanceStage(activeCard.id);
      }
      setStrokes([]);
      setHideSolution(true);
      setNoticeTone('success');
      setNotice(
        quality === 5
          ? `“${activeCard.konu}” başarıyla pekiştirildi ve sonraki aralığa taşındı.`
          : `“${activeCard.konu}” yakın tekrar sırasına geri alındı.`
      );
      const curIdx = queue.findIndex((c) => c.id === activeCard.id);
      if (curIdx >= 0 && queue.length > 1) {
        setSelectedId(queue[(curIdx + 1) % queue.length].id);
      }
    } catch {
      setNoticeTone('error');
      setNotice('Tekrar değerlendirmesi kaydedilemedi; bağlantını kontrol edip tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  if (queue.length === 0) return null;

  return (
    <section
      aria-label="Tekrar karalama alanı ve çözümü gizle modu"
      data-testid="mistake-scratchpad-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PenLine className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Tekrar Karalama Alanı &amp; Çözümü Gizle
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Yanlış kartındaki cevabı gizle, karalama tahtasında kendin çöz ve cevabı açıp kontrol et.
          </p>
        </div>
        <select
          aria-label="Tekrar edilecek yanlış kartı"
          value={activeCard?.id ?? ''}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setStrokes([]);
            setHideSolution(true);
            setNotice(null);
          }}
          className="max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {queue.slice(0, 30).map((c) => (
            <option key={c.id} value={c.id}>
              {c.dersAdi} — {c.konu} (Aşama {c.stage})
            </option>
          ))}
        </select>
      </div>

      {activeCard && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white/80 p-4 space-y-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm text-slate-900 dark:text-white">
                {activeCard.dersAdi} · {activeCard.konu}
              </strong>
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => setHideSolution((v) => !v)}
              >
                {hideSolution ? (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Çözümü Göster
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Çözümü Gizle
                  </>
                )}
              </GlassActionButton>
            </div>

            {activeCard.gorselUrl && (
              <img
                src={activeCard.gorselUrl}
                alt={`${activeCard.dersAdi} — ${activeCard.konu} soru görseli`}
                className="max-h-44 w-full rounded-lg border border-slate-200 object-contain bg-white dark:border-[#1f2633]"
              />
            )}

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/90 p-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
              {hideSolution ? (
                <p className="italic text-slate-500 dark:text-slate-400">
                  Çözüm ve hata notu gizlendi. Sağdaki karalama alanında adımlarını dene, ardından “Çözümü Göster”e bas.
                </p>
              ) : (
                <div className="space-y-1.5 text-slate-800 dark:text-slate-200">
                  <p>{activeCard.notMetni || 'Tekrar notu eklenmemiş.'}</p>
                  {activeCard.ipucu && (
                    <p className="text-emerald-700 dark:text-emerald-300 font-medium">
                      İpucu: {activeCard.ipucu}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <GlassActionButton
                type="button"
                variant="emerald"
                size="xs"
                disabled={busy}
                onClick={() => void handleOutcome(5)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Çözdüm / Hatırladım
              </GlassActionButton>
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                disabled={busy}
                onClick={() => void handleOutcome(1)}
              >
                Tekrar Gerekli
              </GlassActionButton>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { color: '#0284c7', label: 'Mavi' },
                    { color: '#dc2626', label: 'Kırmızı' },
                    { color: '#16a34a', label: 'Yeşil' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.color}
                    type="button"
                    aria-label={`${p.label} kalem`}
                    onClick={() => setPenColor(p.color)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      penColor === p.color ? 'border-slate-900 scale-110 dark:border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                >
                  <Undo2 className="h-3 w-3" aria-hidden="true" />
                  Geri Al
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes([])}
                >
                  <Eraser className="h-3 w-3" aria-hidden="true" />
                  Temizle
                </GlassActionButton>
              </div>
            </div>
            <canvas
              ref={canvasRef}
              width={520}
              height={240}
              aria-label="Soru tekrar karalama tahtası"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-48 touch-none rounded-xl border border-dashed border-slate-300 bg-white cursor-crosshair dark:border-[#252d3d] dark:bg-[#0b1018]"
            />
          </div>
        </div>
      )}

      {notice && (
        <p
          role={noticeTone === 'error' ? 'alert' : 'status'}
          className={`text-xs font-semibold ${
            noticeTone === 'error'
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice}
        </p>
      )}
    </section>
  );
}

// ===========================================================================
// #2 Turlama Tekniği & İnatçı Soru Maliyeti Analizi
// ===========================================================================

export function TouringStrategySimulatorCard({
  exams,
  targetExam,
}: {
  exams: TrialExamRecord[];
  targetExam: string;
}) {
  const defaultType: 'TYT' | 'AYT' | 'LGS' = targetExam.toUpperCase().includes('LGS')
    ? 'LGS'
    : targetExam.toUpperCase().includes('AYT') && !targetExam.toUpperCase().includes('TYT')
      ? 'AYT'
      : 'TYT';
  const [examType, setExamType] = useState<'TYT' | 'AYT' | 'LGS'>(defaultType);
  const [stubbornCount, setStubbornCount] = useState(4);
  const [extraMin, setExtraMin] = useState(2.5);
  const [recoveryPct, setRecoveryPct] = useState(70);

  const sim = useMemo(
    () =>
      computeTouringStrategySimulation({
        exams,
        stubbornCount,
        extraMinPerStubborn: extraMin,
        recoveryRatePct: recoveryPct,
        examType,
      }),
    [exams, stubbornCount, extraMin, recoveryPct, examType]
  );

  return (
    <section
      aria-label="Turlama tekniği ve inatçı soru maliyeti analizi"
      data-testid="touring-strategy-card"
      className="tc-glass-panel tc-advanced-optional rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Turlama Tekniği &amp; İnatçı Soru Maliyeti
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Takıldığın soruda inat etmek yerine işaretleyip geçseydin kaç kolay soruya yetişebileceğini gör.
          </p>
        </div>
        <GlassSegmentedControl<'TYT' | 'AYT' | 'LGS'>
          ariaLabel="Turlama simülatörü sınav türü"
          roleMode="group"
          size="xs"
          value={examType}
          onChange={setExamType}
          options={[
            { id: 'TYT', label: 'TYT' },
            { id: 'AYT', label: 'AYT' },
            { id: 'LGS', label: 'LGS' },
          ]}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            İnat edilen soru ({stubbornCount} soru)
          </span>
          <input
            type="range"
            min={1}
            max={12}
            value={stubbornCount}
            onChange={(e) => setStubbornCount(Number(e.target.value))}
            className="w-full accent-sky-500"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Fazladan süre ({extraMin.toFixed(1)} dk/soru)
          </span>
          <input
            type="range"
            min={1}
            max={6}
            step={0.5}
            value={extraMin}
            onChange={(e) => setExtraMin(Number(e.target.value))}
            className="w-full accent-amber-500"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Kurtarılan kolay soru oranı (%{recoveryPct})
          </span>
          <input
            type="range"
            min={40}
            max={100}
            step={5}
            value={recoveryPct}
            onChange={(e) => setRecoveryPct(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </label>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Kaybedilen Süre</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-rose-700 dark:text-rose-300">
            {sim.wastedMinutes} dk
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Yetişilebilecek Kolay Soru</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
            {sim.reachableEasyQuestions} soru
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Tahmini Ek Net</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-300">
            +{sim.estimatedBonusNet} net
          </p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/75 p-3 dark:border-sky-500/35 dark:bg-sky-950/25">
          <p className="text-[11px] text-sky-800 dark:text-sky-300">Turlama Sonrası Net</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-sky-950 dark:text-white">
            {sim.baselineNet} → {sim.projectedNet}
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
        {sim.perSubjectLimits.map((lim) => (
          <div
            key={lim.dersAdi}
            className="rounded-lg border border-slate-200 bg-white/75 px-3 py-2 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <strong className="text-slate-900 dark:text-white">
              {lim.dersAdi} · maks {lim.maxSecPerQuestion} sn
            </strong>
            <p className="mt-0.5 text-slate-600 dark:text-slate-400">{lim.tip}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ===========================================================================
// #3 2 Dakikalık Sınav Kaygısı Freni (4-7-8 Nefes & Zihin Sıfırlama)
// ===========================================================================

export function ExamAnxietyBrakeCard({
  onStartCalmMicroBlock,
}: {
  onStartCalmMicroBlock?: () => void;
}) {
  const TOTAL_SEC = 114; // 6 x 19s = ~2 dakika
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [checkedSteps, setCheckedSteps] = useState<boolean[]>([false, false, false]);
  const startAtRef = useRef<number | null>(null);
  const accRef = useRef(0);

  const state = resolveBreathingPhaseAtElapsed(elapsedSec, TOTAL_SEC);

  useEffect(() => {
    if (!running) {
      startAtRef.current = null;
      return;
    }
    if (startAtRef.current === null) startAtRef.current = Date.now();
    const id = window.setInterval(() => {
      if (startAtRef.current === null) return;
      const delta = Math.max(0, Math.floor((Date.now() - startAtRef.current) / 1000));
      const next = Math.min(TOTAL_SEC, accRef.current + delta);
      setElapsedSec(next);
      if (next >= TOTAL_SEC) {
        accRef.current = TOTAL_SEC;
        startAtRef.current = null;
        setRunning(false);
      }
    }, 350);
    return () => window.clearInterval(id);
  }, [running]);

  const toggleRun = () => {
    if (running) {
      if (startAtRef.current !== null) {
        accRef.current = Math.min(
          TOTAL_SEC,
          accRef.current + Math.max(0, Math.floor((Date.now() - startAtRef.current) / 1000))
        );
        setElapsedSec(accRef.current);
      }
      startAtRef.current = null;
      setRunning(false);
    } else {
      if (accRef.current >= TOTAL_SEC) {
        accRef.current = 0;
        setElapsedSec(0);
      }
      startAtRef.current = Date.now();
      setRunning(true);
    }
  };

  const reset = () => {
    accRef.current = 0;
    startAtRef.current = null;
    setRunning(false);
    setElapsedSec(0);
  };

  const phaseBadgeCls =
    state.phase === 'inhale'
      ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200'
      : state.phase === 'hold'
        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
        : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';

  return (
    <section
      aria-label="2 dakikalık sınav kaygısı freni"
      data-testid="anxiety-brake-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wind className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            2 Dakikalık Sınav Kaygısı Freni (4-7-8 Nefes)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Deneme öncesi veya zihnin dağıldığında nabzını sakinleştirip yeniden odaklanmanı sağlar.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200">
          Kalan: {formatMmSs(state.totalRemainingSec)}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 items-center">
        <div className="rounded-xl border border-slate-200 bg-white/80 p-4 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`rounded-md px-2 py-0.5 font-semibold ${phaseBadgeCls}`}>
              Tur {state.cycleNumber}/{state.totalCycles}
            </span>
            <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
              {state.isFinished ? 'Tamamlandı' : `${state.phaseRemainingSec} sn`}
            </span>
          </div>
          <p className="font-display text-base font-bold text-slate-900 dark:text-white">
            {state.phaseLabel}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">{state.phaseHint}</p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                state.phase === 'inhale'
                  ? 'bg-sky-500'
                  : state.phase === 'hold'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
              }`}
              style={{ width: `${state.phaseProgressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <GlassActionButton type="button" variant="primary" size="xs" onClick={toggleRun}>
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Duraklat
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {elapsedSec > 0 && !state.isFinished ? 'Devam Et' : 'Nefesi Başlat'}
                </>
              )}
            </GlassActionButton>
            <GlassActionButton type="button" variant="secondary" size="xs" onClick={reset}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Sıfırla
            </GlassActionButton>
            {onStartCalmMicroBlock && (
              <GlassActionButton
                type="button"
                variant="emerald"
                size="xs"
                onClick={onStartCalmMicroBlock}
              >
                <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                10 Dk Sakin Odak
              </GlassActionButton>
            )}
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            3 Adımlı Zihin Sıfırlama
          </p>
          {ANXIETY_GROUNDING_STEPS.map((step, idx) => (
            <label
              key={step}
              className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white/75 p-2.5 cursor-pointer dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <input
                type="checkbox"
                checked={checkedSteps[idx]}
                onChange={() =>
                  setCheckedSteps((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                }
                className="mt-0.5 h-3.5 w-3.5 accent-emerald-500"
              />
              <span
                className={
                  checkedSteps[idx]
                    ? 'line-through text-slate-400 dark:text-slate-500'
                    : 'text-slate-700 dark:text-slate-300'
                }
              >
                {step}
              </span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}

// ===========================================================================
// #4 Çalışma Verimi Karşılaştırması (Net / Saat)
// ===========================================================================

export function StudyEfficiencyNetPerHourCard({
  blocks,
  sessions,
  exams,
}: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams: TrialExamRecord[];
}) {
  const rows = useMemo(
    () => computeStudyEfficiencyBySubject({ blocks, sessions, exams }).slice(0, 6),
    [blocks, sessions, exams]
  );

  if (rows.length === 0) return null;

  const badgeForVerdict = (verdict: (typeof rows)[number]['verdict']) => {
    if (verdict === 'yuksek_verim') {
      return { label: 'Yüksek Verim', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' };
    }
    if (verdict === 'gozden_gecir') {
      return { label: 'Yöntem Değiştir', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200' };
    }
    if (verdict === 'dengeli') {
      return { label: 'Dengeli', cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200' };
    }
    return { label: 'Veri Birikiyor', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
  };

  return (
    <section
      aria-label="Çalışma verimi karşılaştırması"
      data-testid="study-efficiency-card"
      className="tc-glass-panel tc-advanced-optional rounded-2xl p-5 space-y-4"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Award className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Çalışma Verimi Karşılaştırması (Net / Saat)
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Tamamlanan odak saatlerinle denemedeki ders bazlı net değişimini yan yana kıyaslar.
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
        {rows.map((r) => {
          const badge = badgeForVerdict(r.verdict);
          return (
            <article
              key={r.dersAdi}
              className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-slate-900 dark:text-white">{r.dersAdi}</strong>
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-slate-700 dark:text-slate-300">
                <span>Odak: {r.focusedHours} sa</span>
                {r.latestNet !== null && <span>Son Net: {r.latestNet}</span>}
                {r.netDelta !== null && (
                  <span
                    className={
                      r.netDelta >= 0
                        ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                        : 'font-semibold text-rose-700 dark:text-rose-300'
                    }
                  >
                    Değişim: {r.netDelta >= 0 ? `+${r.netDelta}` : r.netDelta}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">{r.recommendation}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ===========================================================================
// #7 Okul Sınav Takvimi (.ics) İçe Aktarma Kartı
// ===========================================================================

export function IcsCalendarImportCard({
  onImportStudyBlocks,
  onImportExamEvent,
}: {
  onImportStudyBlocks: (
    blocks: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }>
  ) => Promise<void>;
  onImportExamEvent?: (input: { ad: string; dersAdi?: string | null; tarih: string }) => void;
}) {
  const [events, setEvents] = useState<ParsedIcsEvent[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = parseIcsEvents(text);
      if (parsed.length === 0) {
        setNoticeTone('error');
        setNotice('Dosyada geçerli .ics takvim etkinliği (VEVENT) bulunamadı.');
        setEvents([]);
        return;
      }
      setEvents(parsed);
      setSelectedIds(new Set(parsed.map((ev) => ev.id)));
      setNoticeTone('success');
      setNotice(`${parsed.length} takvim etkinliği okundu. İçe aktarmak istediklerini seç.`);
    } catch {
      setNoticeTone('error');
      setNotice('.ics dosyası okunamadı. Lütfen geçerli bir takvim dosyası seç.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportSelected = async () => {
    const chosen = events.filter((ev) => selectedIds.has(ev.id));
    if (chosen.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const blockDrafts: Array<{
        dersAdi: string;
        konuNotu: string;
        baslangicZamani: string;
        sureDk: number;
        molaDk: number;
      }> = [];
      let examCount = 0;

      for (const ev of chosen) {
        if (ev.isExam && onImportExamEvent) {
          onImportExamEvent({
            ad: ev.title,
            dersAdi: ev.dersAdi,
            tarih: ev.dateYmd,
          });
          examCount += 1;
        } else {
          blockDrafts.push({
            dersAdi: ev.dersAdi,
            konuNotu: ev.notes ? `${ev.title} (${ev.notes})` : ev.title,
            baslangicZamani: ev.startIso,
            sureDk: ev.durationMin,
            molaDk: 10,
          });
        }
      }

      if (blockDrafts.length > 0) {
        await onImportStudyBlocks(blockDrafts);
      }

      setNoticeTone('success');
      setNotice(
        `${examCount > 0 ? `${examCount} sınav takvimine` : ''}${
          examCount > 0 && blockDrafts.length > 0 ? ' ve ' : ''
        }${blockDrafts.length > 0 ? `${blockDrafts.length} çalışma bloğu programına` : ''} eklendi.`
      );
      setEvents([]);
      setSelectedIds(new Set());
    } catch {
      setNoticeTone('error');
      setNotice('Takvim etkinlikleri içe aktarılırken bir hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Okul sınav takvimi .ics içe aktarma"
      data-testid="ics-calendar-import-card"
      className="tc-glass-panel tc-advanced-optional rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Okul / Kurs Takvimi İçe Aktar (.ics)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Okulunun paylaştığı .ics sınav veya etüt takvimini yükle; yazılı tarihlerini ve blokları otomatik programa ekle.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={(e) => void handleFile(e)}
            aria-label=".ics takvim dosyası yükle"
            className="hidden"
          />
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            .ics Dosyası Seç
          </GlassActionButton>
        </div>
      </div>

      {events.length > 0 && (
        <div className="space-y-2.5 text-xs">
          <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
            {events.map((ev) => {
              const checked = selectedIds.has(ev.id);
              return (
                <label
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 cursor-pointer dark:border-[#1f2633] dark:bg-[#07090d]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(ev.id)) next.delete(ev.id);
                          else next.add(ev.id);
                          return next;
                        });
                      }}
                      className="h-3.5 w-3.5 accent-sky-500"
                    />
                    <span className="truncate font-medium text-slate-900 dark:text-white">
                      {ev.title}
                    </span>
                  </span>
                  <span className="shrink-0 flex items-center gap-2 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    <span
                      className={`rounded px-1.5 py-0.5 font-sans font-semibold ${
                        ev.isExam
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                          : 'bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200'
                      }`}
                    >
                      {ev.isExam ? 'Sınav' : ev.dersAdi}
                    </span>
                    {ev.dateYmd}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedIds.size} / {events.length} etkinlik seçili
            </span>
            <GlassActionButton
              type="button"
              variant="primary"
              size="xs"
              disabled={busy || selectedIds.size === 0}
              onClick={() => void handleImportSelected()}
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Aktarılıyor...' : 'Seçilenleri Programa Aktar'}
            </GlassActionButton>
          </div>
        </div>
      )}

      {notice && (
        <p
          role={noticeTone === 'error' ? 'alert' : 'status'}
          className={`text-xs font-semibold ${
            noticeTone === 'error'
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice}
        </p>
      )}
    </section>
  );
}
