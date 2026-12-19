// src/components/StudentExpansionNextTools.tsx
// Öğrenci araçları (yeni 12 özellik paketinden):
// #1 PreferenceSimulatorCard: Tercih Listesi & Hedef Simülatörü (YKS/LGS)
// #2 PrintableWallPlan helpers: A4 yatay yazdırılabilir haftalık duvar planı
// #3 TopicPrerequisitesCard: Konu Ön Koşul (Bağımlılık) Haritası
// #4 PreExamTrapChecklistCard: Deneme Öncesi Kişisel Tuzak Kontrol Listesi
// #5 DailyHabitChainCard: Günlük Paragraf & Problem Rutin Zinciri
// #12 ExamPacingPlannerCard: Akıllı Deneme Süre Dağılım Planlayıcısı

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  GitBranch,
  GraduationCap,
  ListChecks,
  Plus,
  ShieldCheck,
  Timer,
  Trash2,
} from 'lucide-react';
import type {
  CurriculumTopicStatus,
  ExamCalendarEvent,
  MistakeCard,
  StudyBlock,
} from '../types/timecoach';
import { toYmdLocal } from '../utils/academicFeatures';
import {
  DEFAULT_DAILY_HABITS,
  TOPIC_PREREQUISITE_GRAPH,
  type DailyHabitItem,
  type ExamSectionPace,
  type PreferenceOptionItem,
  buildPersonalTrapChecklist,
  buildPrintableWallPlanHtml,
  compareExamPacing,
  computeHabitChainStats,
  findMissingPrerequisites,
  summarizePreferenceList,
  toggleHabitDate,
} from '../utils/expansionSuiteNext12';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import { fetchPowerSuiteScopeResult, savePowerSuiteScope } from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// #1 Tercih Listesi & Hedef Simülatörü (YKS / LGS)
// ===========================================================================

export function PreferenceSimulatorCard({
  userUid,
  targetExam,
}: {
  userUid: string;
  targetExam: string;
}) {
  const storageKey = `timecoach_preference_list_v1_${userUid}`;
  const isLgs = targetExam.toUpperCase().includes('LGS');
  const [studentScore, setStudentScore] = useState<number>(isLgs ? 430 : 410);
  const [items, setItems] = useState<PreferenceOptionItem[]>(() =>
    readPowerJson<PreferenceOptionItem[]>(storageKey, [])
  );
  const [kurumAdi, setKurumAdi] = useState('');
  const [programAdi, setProgramAdi] = useState('');
  const [sehir, setSehir] = useState('İstanbul');
  const [tabanPuan, setTabanPuan] = useState<number>(isLgs ? 440 : 420);
  const [kontenjan, setKontenjan] = useState<string>('60');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setItems(readPowerJson<PreferenceOptionItem[]>(storageKey, []));
    void fetchPowerSuiteScopeResult<PreferenceOptionItem[]>('preference_list', storageKey, []).then(
      (result) => {
        if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
        writePowerJson(storageKey, result.data);
        setItems(result.data);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: PreferenceOptionItem[]) => {
    userMutatedRef.current = true;
    setItems(next);
    void savePowerSuiteScope('preference_list', storageKey, next);
  };

  const summary = useMemo(
    () => summarizePreferenceList(studentScore, items),
    [studentScore, items]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kurumAdi.trim()) return;
    persist([
      {
        id: `pref-${Date.now()}`,
        kurumAdi: kurumAdi.trim().slice(0, 80),
        programAdi: (programAdi.trim() || (isLgs ? 'Genel Lise' : 'Lisans Programı')).slice(0, 80),
        sehir: sehir.trim().slice(0, 40) || '—',
        tabanPuan: Number.isFinite(tabanPuan) ? Math.max(100, Math.min(560, tabanPuan)) : 400,
        kontenjan: kontenjan.trim() ? Math.max(1, Number(kontenjan) || 0) : null,
      },
      ...items,
    ]);
    setKurumAdi('');
    setProgramAdi('');
  };

  return (
    <section
      aria-label="Tercih listesi ve hedef simülatörü"
      data-testid="preference-simulator-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Tercih Listesi &amp; Hedef Simülatörü ({isLgs ? 'LGS' : 'YKS'})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Tahmini puanına göre tercihlerini Hayal / Hedef / Güvenli bantlarında dengeli sırala.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <span>Tahmini Puanım:</span>
          <input
            type="number"
            min={100}
            max={560}
            step={0.5}
            aria-label="Tahmini yerleştirme puanım"
            value={studentScore}
            onChange={(e) => setStudentScore(Number(e.target.value) || 0)}
            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono-tabular">
        <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-2.5 dark:border-violet-500/30 dark:bg-violet-950/25">
          <p className="text-[11px] font-medium text-violet-800 dark:text-violet-300">Hayal</p>
          <p className="text-lg font-bold text-violet-950 dark:text-white">{summary.counts.hayal}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 dark:border-sky-500/30 dark:bg-sky-950/25">
          <p className="text-[11px] font-medium text-sky-800 dark:text-sky-300">Hedef</p>
          <p className="text-lg font-bold text-sky-950 dark:text-white">{summary.counts.hedef}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-950/25">
          <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">Güvenli</p>
          <p className="text-lg font-bold text-emerald-950 dark:text-white">{summary.counts.guvenli}</p>
        </div>
      </div>

      {summary.warning && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/25 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {summary.warning}
        </p>
      )}

      <form onSubmit={handleAdd} className="grid gap-2 sm:grid-cols-6 text-xs">
        <input
          value={kurumAdi}
          onChange={(e) => setKurumAdi(e.target.value)}
          placeholder={isLgs ? 'Lise Adı' : 'Üniversite Adı'}
          aria-label={isLgs ? 'Lise adı' : 'Üniversite adı'}
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={programAdi}
          onChange={(e) => setProgramAdi(e.target.value)}
          placeholder={isLgs ? 'Dil / Program' : 'Bölüm Adı'}
          aria-label="Program veya bölüm adı"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={sehir}
          onChange={(e) => setSehir(e.target.value)}
          placeholder="Şehir"
          aria-label="Şehir"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <div className="flex gap-1.5">
          <input
            type="number"
            min={100}
            max={560}
            step={0.5}
            aria-label="Taban puan"
            value={tabanPuan}
            onChange={(e) => setTabanPuan(Number(e.target.value) || 0)}
            placeholder="Taban"
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          <input
            type="number"
            min={1}
            aria-label="Kontenjan"
            value={kontenjan}
            onChange={(e) => setKontenjan(e.target.value)}
            placeholder="Kont."
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </div>
        <GlassActionButton type="submit" variant="primary" size="xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ekle
        </GlassActionButton>
      </form>

      {summary.enriched.length > 0 && (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
          {summary.enriched.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs bg-white/70 dark:bg-[#07090d]"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {row.kurumAdi} · {row.programAdi}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {row.sehir} · Taban: <span className="font-mono-tabular">{row.tabanPuan}</span>
                  {row.kontenjan ? ` · Kontenjan: ${row.kontenjan}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-bold ${
                    row.tier === 'hayal'
                      ? 'bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-200'
                      : row.tier === 'guvenli'
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200'
                  }`}
                >
                  {row.label} ({row.gap >= 0 ? `+${row.gap}` : row.gap})
                </span>
                <button
                  type="button"
                  aria-label={`${row.kurumAdi} tercihini sil`}
                  onClick={() => persist(items.filter((i) => i.id !== row.id))}
                  className="rounded-lg p-1 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #2 Yazdırılabilir Haftalık Duvar Planı Yardımcıları
// ===========================================================================

export function printWeeklyWallPlan(input: {
  studentName: string;
  targetExam: string;
  blocks: StudyBlock[];
  exams?: ExamCalendarEvent[];
}) {
  const html = buildPrintableWallPlanHtml(input);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => iframe.remove(), 1200);
    }, 250);
  } else {
    iframe.remove();
  }
}

// ===========================================================================
// #3 Konu Ön Koşul (Bağımlılık) Haritası
// ===========================================================================

export function TopicPrerequisitesCard({
  curriculumStatus,
  onAddTopicBlock,
}: {
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  onAddTopicBlock: (dersAdi: string, topic: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(TOPIC_PREREQUISITE_GRAPH[0].id);
  const [addedTopic, setAddedTopic] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const activeNode =
    TOPIC_PREREQUISITE_GRAPH.find((n) => n.id === selectedId) ?? TOPIC_PREREQUISITE_GRAPH[0];
  const prereqs = useMemo(
    () => findMissingPrerequisites(activeNode.id, curriculumStatus),
    [activeNode.id, curriculumStatus]
  );

  const handleSchedule = async (dersAdi: string, konu: string) => {
    setScheduleError(null);
    setAddedTopic(null);
    try {
      await onAddTopicBlock(dersAdi, `${konu} (Ön Koşul Telafisi)`);
      setAddedTopic(konu);
      window.setTimeout(() => setAddedTopic(null), 2000);
    } catch (err) {
      setScheduleError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Telafi bloğu plana eklenirken bir hata oluştu. Lütfen tekrar deneyin.'
      );
    }
  };

  return (
    <section
      aria-label="Konu ön koşul haritası"
      data-testid="topic-prerequisites-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Konu Ön Koşul Haritası
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Zorlandığın bir konunun temel taşlarını gör ve eksik olanı tek tıkla plana ekle.
          </p>
        </div>
        <select
          aria-label="Hedef konu seç"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {TOPIC_PREREQUISITE_GRAPH.map((n) => (
            <option key={n.id} value={n.id}>
              {n.dersAdi} · {n.konu}
            </option>
          ))}
        </select>
      </div>

      {scheduleError && (
        <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
          {scheduleError}
        </p>
      )}
      {addedTopic && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          “{addedTopic}” için telafi bloğu haftalık plana eklendi.
        </p>
      )}

      <div className="grid gap-2.5 md:grid-cols-3">
        {prereqs.map((pre) => (
          <article
            key={`${activeNode.id}-${pre.konu}`}
            className={`rounded-xl border p-3.5 text-xs flex flex-col justify-between gap-2.5 ${
              pre.isCompleted
                ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-950/20'
                : 'border-amber-200 bg-amber-50/50 dark:border-amber-500/30 dark:bg-amber-950/20'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {pre.dersAdi} · {pre.konu}
                </span>
                <span
                  className={`text-[11px] font-bold ${
                    pre.isCompleted
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {pre.isCompleted ? 'Tamam' : 'Eksik'}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{pre.reason}</p>
            </div>
            {!pre.isCompleted && (
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => void handleSchedule(pre.dersAdi, pre.konu)}
              >
                + Plana Telafi Ekle
              </GlassActionButton>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

// ===========================================================================
// #4 Deneme Öncesi Kişisel Tuzak Kontrol Listesi
// ===========================================================================

export function PreExamTrapChecklistCard({ cards }: { cards: MistakeCard[] }) {
  const traps = useMemo(() => buildPersonalTrapChecklist(cards), [cards]);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const toggle = (id: string) =>
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <section
      aria-label="Deneme öncesi kişisel tuzak kontrol listesi"
      data-testid="pre-exam-trap-checklist"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Deneme Öncesi 60 Saniyelik Tuzak Kontrolü
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Yanlış kutundaki kayıtlarından derlendi. Sınav başlamadan hemen önce gözden geçir.
          </p>
        </div>
        <span className="font-mono-tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          {checkedIds.length}/{traps.length} okundu
        </span>
      </div>

      <ul className="space-y-1.5">
        {traps.map((item) => {
          const isChecked = checkedIds.includes(item.id);
          return (
            <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white/75 px-3 py-2 text-xs transition hover:border-sky-300 dark:border-[#1f2633] dark:bg-[#07090d] dark:hover:border-sky-500/50">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggle(item.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span
                  className={`flex-1 ${
                    isChecked
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {item.title}
                </span>
                {item.count > 0 && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                    {item.count}×
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ===========================================================================
// #5 Günlük Paragraf & Problem Rutin Zinciri
// ===========================================================================

export function DailyHabitChainCard({ userUid }: { userUid: string }) {
  const storageKey = `timecoach_habit_chains_v1_${userUid}`;
  const [todayYmd, setTodayYmd] = useState<string>(() => toYmdLocal(new Date()));
  const [habits, setHabits] = useState<DailyHabitItem[]>(() =>
    readPowerJson<DailyHabitItem[]>(storageKey, DEFAULT_DAILY_HABITS)
  );
  const [newLabel, setNewLabel] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    const syncDate = () => {
      const current = toYmdLocal(new Date());
      setTodayYmd((prev) => (prev === current ? prev : current));
    };
    const timer = window.setInterval(syncDate, 60_000);
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setHabits(readPowerJson<DailyHabitItem[]>(storageKey, DEFAULT_DAILY_HABITS));
    void fetchPowerSuiteScopeResult<DailyHabitItem[]>(
      'habit_chains',
      storageKey,
      DEFAULT_DAILY_HABITS
    ).then((result) => {
      if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
      writePowerJson(storageKey, result.data);
      setHabits(result.data);
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: DailyHabitItem[]) => {
    userMutatedRef.current = true;
    setHabits(next);
    void savePowerSuiteScope('habit_chains', storageKey, next);
  };

  const handleToggle = (id: string) => {
    persist(habits.map((h) => (h.id === id ? toggleHabitDate(h, todayYmd) : h)));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    persist([
      ...habits,
      {
        id: `hab-${Date.now()}`,
        label: newLabel.trim().slice(0, 40),
        targetText: newTarget.trim().slice(0, 24) || '15 dk',
        completedDates: [],
        freezeDates: [],
      },
    ]);
    setNewLabel('');
    setNewTarget('');
  };

  return (
    <section
      aria-label="Günlük paragraf ve problem rutin zinciri"
      data-testid="daily-habit-chain-card"
      className="tc-glass-panel rounded-2xl p-4 sm:p-5 space-y-3 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          Günlük Mikro Rutin Zinciri
        </h2>
        <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
          Bugün: {habits.filter((h) => h.completedDates.includes(todayYmd)).length}/{habits.length}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {habits.map((habit) => {
          const stats = computeHabitChainStats(habit, todayYmd);
          return (
            <button
              key={habit.id}
              type="button"
              aria-pressed={stats.doneToday}
              onClick={() => handleToggle(habit.id)}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition min-h-[44px] ${
                stats.doneToday
                  ? 'border-emerald-400 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/45 dark:bg-emerald-950/30 dark:text-emerald-100'
                  : 'border-slate-200 bg-white/80 text-slate-800 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:border-sky-500'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{habit.label}</p>
                <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  {habit.targetText} · {stats.streakDays} gün seri
                </p>
              </div>
              {stats.doneToday ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2 text-xs">
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Örn: Geometri Çizim"
          aria-label="Yeni rutin adı"
          className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={newTarget}
          onChange={(e) => setNewTarget(e.target.value)}
          placeholder="Hedef (ör. 10 soru)"
          aria-label="Rutin hedefi"
          className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton type="submit" variant="secondary" size="xs">
          Rutin Ekle
        </GlassActionButton>
      </form>
    </section>
  );
}

// ===========================================================================
// #12 Akıllı Deneme Süre Dağılım Planlayıcısı
// ===========================================================================

const DEFAULT_TYT_PACING: ExamSectionPace[] = [
  { dersAdi: 'Türkçe', plannedMin: 40, actualMin: null },
  { dersAdi: 'Sosyal', plannedMin: 20, actualMin: null },
  { dersAdi: 'Matematik', plannedMin: 75, actualMin: null },
  { dersAdi: 'Fen', plannedMin: 30, actualMin: null },
];

export function ExamPacingPlannerCard({
  userUid,
  examType = 'TYT',
}: {
  userUid: string;
  examType?: string;
}) {
  const storageKey = `timecoach_exam_pacing_v1_${userUid}`;
  const totalBudget = examType.toUpperCase().includes('LGS') ? 155 : 165;
  const [sections, setSections] = useState<ExamSectionPace[]>(() =>
    readPowerJson<ExamSectionPace[]>(storageKey, DEFAULT_TYT_PACING)
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setSections(readPowerJson<ExamSectionPace[]>(storageKey, DEFAULT_TYT_PACING));
    void fetchPowerSuiteScopeResult<ExamSectionPace[]>(
      'exam_pacing_plans',
      storageKey,
      DEFAULT_TYT_PACING
    ).then((result) => {
      if (
        !active ||
        userMutatedRef.current ||
        !result.found ||
        !Array.isArray(result.data) ||
        result.data.length === 0
      ) {
        return;
      }
      writePowerJson(storageKey, result.data);
      setSections(result.data);
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const analysis = useMemo(
    () => compareExamPacing(sections, totalBudget),
    [sections, totalBudget]
  );

  const updateRow = (idx: number, patch: Partial<ExamSectionPace>) => {
    setSections((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSave = () => {
    userMutatedRef.current = true;
    void savePowerSuiteScope('exam_pacing_plans', storageKey, sections);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <section
      aria-label="Akıllı deneme süre dağılım planlayıcısı"
      data-testid="exam-pacing-planner-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Timer className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Deneme Süre Dağılım Planlayıcısı
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Planlanan ve gerçekleşen ders sürelerini yan yana kıyaslayıp turlama eşiklerini ayarlayın.
          </p>
        </div>
        <span className="font-mono-tabular text-[11px] font-bold text-slate-700 dark:text-slate-200">
          Plan: {analysis.totalPlanned}/{totalBudget} dk · Gerçek: {analysis.totalActual} dk
        </span>
      </div>

      <div className="space-y-2">
        {analysis.rows.map((row, idx) => (
          <div
            key={row.dersAdi}
            className="grid gap-2 sm:grid-cols-12 items-center rounded-xl border border-slate-200 bg-white/75 p-2.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <span className="sm:col-span-2 font-semibold text-slate-900 dark:text-white">
              {row.dersAdi}
            </span>
            <label className="sm:col-span-3 flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Hedef</span>
              <input
                type="number"
                min={5}
                max={180}
                value={row.plannedMin}
                onChange={(e) => updateRow(idx, { plannedMin: Number(e.target.value) || 0 })}
                className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
              />
              <span>dk</span>
            </label>
            <label className="sm:col-span-3 flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Gerçek</span>
              <input
                type="number"
                min={0}
                max={180}
                placeholder="—"
                value={row.actualMin ?? ''}
                onChange={(e) =>
                  updateRow(idx, {
                    actualMin: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
              />
              <span>dk</span>
            </label>
            <span
              className={`sm:col-span-4 text-[11px] font-medium ${
                row.status === 'over'
                  ? 'text-amber-700 dark:text-amber-300'
                  : row.status === 'fast'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {row.tip}
            </span>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <GlassActionButton type="button" variant="primary" size="xs" onClick={handleSave}>
          {savedNotice ? 'Kaydedildi ✓' : 'Süre Planını Kaydet'}
        </GlassActionButton>
      </div>
    </section>
  );
}
