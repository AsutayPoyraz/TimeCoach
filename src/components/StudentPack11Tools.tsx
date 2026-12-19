// src/components/StudentPack11Tools.tsx
// Öğrenci araçları:
// #1 Gerçek Saatli Tam Sınav Simülasyonu
// #2 Soru Ağırlıklı Öncelik Haritası (ROI)
// #3 Özel Etiketleme & Tek Kutu Küresel Arama
// #5 Çevrimdışı Çalışma Paketi (tek dosya HTML indir)
// #9 Haftalık Anonim Sınıf Nabzı (öğrenci anonim katılım kartı)

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarPlus,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Timer,
  X,
} from 'lucide-react';
import type { MistakeCard, StudyBlock, TrialExamRecord } from '../types/timecoach';
import { toYmdLocal } from '../utils/academicFeatures';
import { readPowerJson, type FlashcardItem } from '../utils/powerSuite';
import {
  fetchPowerSuiteScopeResult,
  savePowerSuiteScope,
  submitAnonymousClassPulse,
} from '../utils/powerSuiteSync';
import {
  DEFAULT_CUSTOM_TAG_STORE,
  EXAM_SIM_BLUEPRINTS,
  buildOfflineStudyPackHtml,
  computeTopicRoiRanking,
  formatMmSs,
  getIsoWeekKey,
  inferRoiExamType,
  normalizeCustomTagStore,
  normalizeTagLabel,
  resolveExamSimSectionAtElapsed,
  runGlobalStudySearch,
  sanitizePulseEntry,
  type AnonymousPulseEntry,
  type CustomTagStore,
} from '../utils/featurePack11';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

// ===========================================================================
// #1 Gerçek Saatli Tam Sınav Simülasyonu
// ===========================================================================

export function RealTimeFullExamSimulatorCard({
  defaultExam = 'TYT',
  onFinished,
}: {
  defaultExam?: string;
  onFinished?: (payload: {
    examType: 'TYT' | 'AYT' | 'LGS';
    elapsedMinutes: number;
    label: string;
  }) => void | Promise<void>;
}) {
  const initialBlueprintId = useMemo(() => {
    const up = defaultExam.toUpperCase();
    if (up.includes('LGS')) return 'LGS_SOZEL';
    if (up.includes('AYT') && up.includes('EŞİT')) return 'AYT_EA';
    if (up.includes('AYT') && !up.includes('TYT')) return 'AYT_SAY';
    return 'TYT';
  }, [defaultExam]);

  const [blueprintId, setBlueprintId] = useState<string>(initialBlueprintId);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [pauseCount, setPauseCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [finishNotice, setFinishNotice] = useState<string | null>(null);
  const [savingFinish, setSavingFinish] = useState(false);
  const containerRef = useRef<HTMLElement | null>(null);
  const runStartAtRef = useRef<number | null>(null);
  const accumulatedSecRef = useRef(0);

  const blueprint =
    EXAM_SIM_BLUEPRINTS.find((b) => b.id === blueprintId) ?? EXAM_SIM_BLUEPRINTS[0];
  const sim = resolveExamSimSectionAtElapsed(blueprint, elapsedSec);

  useEffect(() => {
    if (!running) {
      runStartAtRef.current = null;
      return;
    }
    const totalSec = blueprint.totalMinutes * 60;
    if (runStartAtRef.current === null) {
      runStartAtRef.current = Date.now();
    }
    const syncElapsed = () => {
      if (runStartAtRef.current === null) return;
      const deltaSec = Math.max(0, Math.floor((Date.now() - runStartAtRef.current) / 1000));
      const next = Math.min(totalSec, accumulatedSecRef.current + deltaSec);
      setElapsedSec(next);
      if (next >= totalSec) {
        accumulatedSecRef.current = totalSec;
        runStartAtRef.current = null;
        setRunning(false);
        setFinishNotice(
          `${blueprint.label} süresi tamamlandı! Sonuçlarını deneme analizine ekleyebilirsin.`
        );
      }
    };
    const id = window.setInterval(syncElapsed, 500);
    return () => window.clearInterval(id);
  }, [running, blueprint]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Desteklenmeyen ortamda sessiz geç
    }
  };

  return (
    <section
      ref={containerRef}
      aria-label="Gerçek saatli tam sınav simülasyonu"
      data-testid="full-exam-sim-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Timer className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Gerçek Saatli Tam Sınav Simülasyonu
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Resmi süre ve bölüm sırasıyla prova yap; duraklatma sayın kayıt altında tutulur.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sınav simülasyonu seçimi"
            value={blueprintId}
            disabled={running}
            onChange={(e) => {
              accumulatedSecRef.current = 0;
              runStartAtRef.current = null;
              setBlueprintId(e.target.value);
              setElapsedSec(0);
              setPauseCount(0);
              setFinishNotice(null);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {EXAM_SIM_BLUEPRINTS.map((bp) => (
              <option key={bp.id} value={bp.id}>
                {bp.label}
              </option>
            ))}
          </select>
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isFullscreen ? 'Çık' : 'Tam Ekran'}
          </GlassActionButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Kalan Toplam Süre</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {formatMmSs(sim.remainingTotalSec)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Önerilen Bölüm ({sim.sectionIndex + 1}/{blueprint.sections.length})
          </p>
          <p className="mt-1 text-sm font-bold text-sky-700 dark:text-sky-300">
            {sim.currentSection.label} · {sim.currentSection.questionCount} soru
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            Bölümde kalan: {formatMmSs(sim.sectionRemainingSec)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">İlerleme &amp; Duraklatma</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
            %{sim.progressPct}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              · {pauseCount} mola
            </span>
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
            <div
              className="h-full rounded-full bg-sky-500 transition-all"
              style={{ width: `${sim.progressPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-4 text-[11px]">
        {blueprint.sections.map((sec, idx) => (
          <div
            key={sec.id}
            className={`rounded-lg border px-2.5 py-2 ${
              idx === sim.sectionIndex
                ? 'border-sky-400 bg-sky-50 text-sky-900 dark:border-sky-500/50 dark:bg-sky-950/40 dark:text-sky-100'
                : idx < sim.sectionIndex
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200'
                  : 'border-slate-200 bg-white/60 text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d]/70 dark:text-slate-400'
            }`}
          >
            <strong className="block truncate">{sec.label}</strong>
            <span className="font-mono-tabular">
              {sec.questionCount} soru · {sec.recommendedMinutes} dk
            </span>
          </div>
        ))}
      </div>

      {finishNotice && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {finishNotice}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <GlassActionButton
            type="button"
            variant="primary"
            size="xs"
            onClick={() => {
              if (running) {
                if (runStartAtRef.current !== null) {
                  const deltaSec = Math.max(
                    0,
                    Math.floor((Date.now() - runStartAtRef.current) / 1000)
                  );
                  const totalSec = blueprint.totalMinutes * 60;
                  const next = Math.min(totalSec, accumulatedSecRef.current + deltaSec);
                  accumulatedSecRef.current = next;
                  setElapsedSec(next);
                }
                runStartAtRef.current = null;
                setRunning(false);
                setPauseCount((c) => c + 1);
              } else {
                const totalSec = blueprint.totalMinutes * 60;
                if (accumulatedSecRef.current >= totalSec) {
                  accumulatedSecRef.current = 0;
                  setElapsedSec(0);
                  setPauseCount(0);
                }
                setFinishNotice(null);
                runStartAtRef.current = Date.now();
                setRunning(true);
              }
            }}
          >
            {running ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Duraklat
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {elapsedSec > 0 && !sim.isFinished ? 'Devam Et' : 'Simülasyonu Başlat'}
              </>
            )}
          </GlassActionButton>
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              accumulatedSecRef.current = 0;
              runStartAtRef.current = null;
              setRunning(false);
              setElapsedSec(0);
              setPauseCount(0);
              setFinishNotice(null);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Sıfırla
          </GlassActionButton>
        </div>
        {onFinished && elapsedSec >= 60 && (
          <GlassActionButton
            type="button"
            variant="sky"
            size="xs"
            disabled={savingFinish}
            onClick={async () => {
              if (running && runStartAtRef.current !== null) {
                const deltaSec = Math.max(
                  0,
                  Math.floor((Date.now() - runStartAtRef.current) / 1000)
                );
                accumulatedSecRef.current = Math.min(
                  blueprint.totalMinutes * 60,
                  accumulatedSecRef.current + deltaSec
                );
                runStartAtRef.current = null;
              }
              setRunning(false);
              setSavingFinish(true);
              const mins = Math.max(1, Math.round(accumulatedSecRef.current / 60));
              try {
                await onFinished({
                  examType:
                    blueprint.examType === 'LGS'
                      ? 'LGS'
                      : blueprint.examType === 'AYT'
                        ? 'AYT'
                        : 'TYT',
                  elapsedMinutes: mins,
                  label: `${blueprint.label} Provası`,
                });
                setFinishNotice(`Prova süresi (${mins} dk) haftalık programına kaydedildi.`);
              } catch {
                setFinishNotice('Prova süresi kaydedilirken bir hata oluştu; tekrar dene.');
              } finally {
                setSavingFinish(false);
              }
            }}
          >
            {savingFinish ? 'Kaydediliyor...' : 'Provayı Bitir & Kaydet'}
          </GlassActionButton>
        )}
      </div>
    </section>
  );
}

// ===========================================================================
// #2 Soru Ağırlıklı Öncelik Haritası (ROI Prioritizer)
// ===========================================================================

export function TopicRoiPriorityMapCard({
  targetExam,
  exams,
  mistakeCards,
  onAddTopicBlock,
}: {
  targetExam: string;
  exams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
  onAddTopicBlock?: (dersAdi: string, topic: string) => Promise<void>;
}) {
  const [examType, setExamType] = useState<'TYT' | 'AYT' | 'LGS'>(() =>
    inferRoiExamType(targetExam)
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');

  const ranked = useMemo(
    () => computeTopicRoiRanking({ examType, exams, mistakeCards }).slice(0, 6),
    [examType, exams, mistakeCards]
  );

  return (
    <section
      aria-label="Soru ağırlıklı öncelik haritası"
      data-testid="topic-roi-priority-card"
      className="tc-glass-panel tc-advanced-optional rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Soru Ağırlıklı Öncelik Haritası (Net / Saat)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Sınav soru sayısı, çalışma süresi ve aktif yanlışların birleşimiyle en yüksek getirili konuları sıralar.
          </p>
        </div>
        <GlassSegmentedControl<'TYT' | 'AYT' | 'LGS'>
          ariaLabel="Öncelik haritası sınav türü"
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

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
        {ranked.map((item) => (
          <article
            key={item.id}
            className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <strong className="block truncate text-slate-900 dark:text-white">
                  {item.konu}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {item.dersAdi}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold ${
                  item.tier === 'kritik'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                    : item.tier === 'yuksek'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200'
                }`}
              >
                {item.roiScore}x
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.reason}</p>
            {onAddTopicBlock && (
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                disabled={busyId === item.id}
                onClick={async () => {
                  setBusyId(item.id);
                  setNotice(null);
                  try {
                    await onAddTopicBlock(item.dersAdi, item.konu);
                    setNoticeTone('success');
                    setNotice(`“${item.dersAdi} — ${item.konu}” haftalık programına eklendi.`);
                  } catch {
                    setNoticeTone('error');
                    setNotice('Konu bloğu eklenemedi. Lütfen tekrar dene.');
                  } finally {
                    setBusyId(null);
                  }
                }}
              >
                <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                {busyId === item.id ? 'Ekleniyor...' : 'Plana Ekle'}
              </GlassActionButton>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

// ===========================================================================
// #3 Özel Etiketleme & Tek Kutu Küresel Arama
// ===========================================================================

export function CustomTagAndGlobalSearchBar({
  userKey,
  blocks,
  mistakeCards,
  onNavigate,
}: {
  userKey: string;
  blocks: StudyBlock[];
  mistakeCards: MistakeCard[];
  onNavigate: (target: 'planner' | 'review') => void;
}) {
  const storageKey = `timecoach_custom_tags_v1_${userKey}`;
  const [store, setStore] = useState<CustomTagStore>(() =>
    normalizeCustomTagStore(readPowerJson(storageKey, DEFAULT_CUSTOM_TAG_STORE))
  );
  const [query, setQuery] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [selectedTargetKind, setSelectedTargetKind] = useState<'block' | 'mistake'>('block');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [showTagManager, setShowTagManager] = useState(false);

  useEffect(() => {
    setStore(normalizeCustomTagStore(readPowerJson(storageKey, DEFAULT_CUSTOM_TAG_STORE)));
    let active = true;
    void fetchPowerSuiteScopeResult('custom_tags', storageKey, DEFAULT_CUSTOM_TAG_STORE).then(
      (res) => {
        if (active && res.found && res.data) setStore(normalizeCustomTagStore(res.data));
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persistStore = (next: CustomTagStore) => {
    setStore(next);
    void savePowerSuiteScope('custom_tags', storageKey, next);
  };

  const hits = useMemo(
    () => runGlobalStudySearch({ query, blocks, mistakeCards, tagStore: store }),
    [query, blocks, mistakeCards, store]
  );

  const handleAddTag = () => {
    const clean = normalizeTagLabel(newTagInput);
    if (!clean) return;
    if (store.availableTags.includes(clean)) {
      setNewTagInput('');
      return;
    }
    persistStore({ ...store, availableTags: [...store.availableTags, clean].slice(0, 30) });
    setNewTagInput('');
  };

  const toggleTagOnItem = (tag: string) => {
    if (!selectedTargetId) return;
    const mapKey = selectedTargetKind === 'block' ? 'blockTags' : 'mistakeTags';
    const current = store[mapKey][selectedTargetId] ?? [];
    const nextList = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag].slice(0, 8);
    const nextMap = { ...store[mapKey] };
    if (nextList.length === 0) {
      delete nextMap[selectedTargetId];
    } else {
      nextMap[selectedTargetId] = nextList;
    }
    persistStore({
      ...store,
      [mapKey]: nextMap,
    });
  };

  const activeItems =
    selectedTargetKind === 'block'
      ? blocks.map((b) => ({
          id: String(b.blockId),
          label: `${b.dersAdi}${b.konuNotu ? ` — ${b.konuNotu}` : ''}`,
        }))
      : mistakeCards.map((m) => ({
          id: m.id,
          label: `${m.dersAdi} — ${m.konu}`,
        }));

  const currentAssignedTags = selectedTargetId
    ? store[selectedTargetKind === 'block' ? 'blockTags' : 'mistakeTags'][selectedTargetId] ?? []
    : [];

  return (
    <section
      aria-label="Küresel arama ve özel etiketleme"
      data-testid="global-search-tags-card"
      className="tc-glass-panel rounded-2xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Blok, yanlış kartı veya #etiket ara..."
            aria-label="Tek kutu küresel arama"
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Aramayı temizle"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <GlassActionButton
          type="button"
          variant={showTagManager ? 'primary' : 'secondary'}
          size="xs"
          onClick={() => setShowTagManager((v) => !v)}
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          Etiket Yönet
        </GlassActionButton>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {store.availableTags.slice(0, 10).map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setQuery(`#${tag}`)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-300 dark:hover:text-sky-300"
          >
            #{tag}
          </button>
        ))}
      </div>

      {query.trim() && (
        <div className="rounded-xl border border-slate-200 bg-white/85 p-2 space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]">
          {hits.length === 0 ? (
            <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              “{query}” için eşleşen kayıt bulunamadı.
            </p>
          ) : (
            hits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => onNavigate(hit.targetScreen)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-sky-50 dark:hover:bg-sky-950/35"
              >
                <div className="min-w-0">
                  <strong className="block truncate text-slate-900 dark:text-white">
                    {hit.title}
                  </strong>
                  <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {hit.subtitle}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  {hit.kind === 'block' ? 'Program' : 'Yanlış Kutusu'}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {showTagManager && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              placeholder="Yeni etiket (ör. Deneme 4)"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-white"
            />
            <GlassActionButton type="button" variant="primary" size="xs" onClick={handleAddTag}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Etiket Ekle
            </GlassActionButton>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Etiketlenecek tür"
              value={selectedTargetKind}
              onChange={(e) => {
                setSelectedTargetKind(e.target.value as 'block' | 'mistake');
                setSelectedTargetId('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-white"
            >
              <option value="block">Çalışma Bloğu Etiketle</option>
              <option value="mistake">Yanlış Kartı Etiketle</option>
            </select>
            <select
              aria-label="Etiketlenecek öğe"
              value={selectedTargetId}
              onChange={(e) => setSelectedTargetId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-white"
            >
              <option value="">Kayıt seçin...</option>
              {activeItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.label}
                </option>
              ))}
            </select>
          </div>
          {selectedTargetId && (
            <div className="flex flex-wrap gap-1.5">
              {store.availableTags.map((tag) => {
                const assigned = currentAssignedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTagOnItem(tag)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      assigned
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-300'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #5 Çevrimdışı Çalışma Paketi İndir
// ===========================================================================

export function OfflineStudyPackCard({
  userUid,
  studentName,
  targetExam,
  blocks,
  exams,
  mistakeCards,
}: {
  userUid: string;
  studentName: string;
  targetExam: string;
  blocks: StudyBlock[];
  exams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
}) {
  const [notice, setNotice] = useState<string | null>(null);

  const handleDownload = () => {
    const flashcards = readPowerJson<FlashcardItem[]>(`timecoach_flashcards_v1_${userUid}`, []);
    const topRoiTopics = computeTopicRoiRanking({
      examType: inferRoiExamType(targetExam),
      exams,
      mistakeCards,
    }).slice(0, 6);

    const html = buildOfflineStudyPackHtml({
      studentName,
      targetExam,
      blocks,
      mistakeCards,
      flashcards: Array.isArray(flashcards) ? flashcards : [],
      topRoiTopics,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-cevrimdisi-paket-${toYmdLocal(new Date())}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Çevrimdışı çalışma paketin indirildi. İnternet olmadan telefonda/bilgisayarda açabilirsin.');
  };

  return (
    <section
      aria-label="Çevrimdışı çalışma paketi indir"
      data-testid="offline-study-pack-card"
      className="tc-glass-panel tc-advanced-optional rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="max-w-xl">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Download className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Çevrimdışı Çalışma Paketi
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Bekleyen bloklarını, yanlış kartlarını, flashcard&apos;larını ve en yüksek getirili konuları tek bir çevrimdışı HTML dosyası olarak indir.
        </p>
        {notice && (
          <p role="status" className="mt-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {notice}
          </p>
        )}
      </div>
      <GlassActionButton type="button" variant="primary" size="xs" onClick={handleDownload}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Paketi İndir (.html)
      </GlassActionButton>
    </section>
  );
}

// ===========================================================================
// #9 Haftalık Anonim Sınıf Nabzı (Öğrenci Tarafı)
// ===========================================================================

export function StudentClassPulseCard({
  classKey,
  classOptions,
}: {
  classKey: string;
  classOptions?: Array<{ key: string; label: string }>;
}) {
  const [activeClassKey, setActiveClassKey] = useState<string>(classKey);
  useEffect(() => {
    if (classOptions && classOptions.length > 0) {
      if (!classOptions.some((o) => o.key === activeClassKey)) {
        setActiveClassKey(classOptions[0].key);
      }
    } else {
      setActiveClassKey(classKey);
    }
  }, [classKey, classOptions, activeClassKey]);

  const effectiveClassKey =
    classOptions && classOptions.length > 0 ? activeClassKey : classKey;
  const weekKey = getIsoWeekKey();
  const submittedFlagKey = `timecoach_pulse_sent_${effectiveClassKey}_${weekKey}`;
  const storageKey = `timecoach_class_pulse_polls_v1_${effectiveClassKey}`;

  const [understanding, setUnderstanding] = useState(3);
  const [workload, setWorkload] = useState(3);
  const [stress, setStress] = useState(3);
  const [comment, setComment] = useState('');
  const [alreadySent, setAlreadySent] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(submittedFlagKey) === 'true';
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      setAlreadySent(window.localStorage.getItem(submittedFlagKey) === 'true');
    } catch {
      setAlreadySent(false);
    }
    setErrorMsg(null);
  }, [submittedFlagKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const entry = sanitizePulseEntry({
        classKey: effectiveClassKey,
        understanding,
        workload,
        stress,
        comment,
        weekKey,
      });
      const result = await submitAnonymousClassPulse<AnonymousPulseEntry>(
        effectiveClassKey,
        storageKey,
        entry
      );
      if (!result.ok) {
        setErrorMsg(result.error || 'Anonim yanıt gönderilemedi. Lütfen tekrar dene.');
        return;
      }
      try {
        window.localStorage.setItem(submittedFlagKey, 'true');
      } catch {
        // yoksay
      }
      setAlreadySent(true);
      setComment('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Haftalık anonim sınıf nabzı"
      data-testid="student-class-pulse-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Haftalık Anonim Sınıf Nabzı ({weekKey})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Yanıtların isimsiz olarak toplanır; öğretmenin yalnızca sınıf ortalamasını görür.
          </p>
        </div>
        {classOptions && classOptions.length > 1 && (
          <select
            aria-label="Nabız gönderilecek sınıf"
            value={effectiveClassKey}
            onChange={(e) => setActiveClassKey(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {classOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {alreadySent ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          Bu haftaki anonim nabız yanıtın kaydedildi. Katkın için teşekkürler!
        </p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Konu Anlama ({understanding}/5)
              </span>
              <input
                type="range"
                min={1}
                max={5}
                value={understanding}
                onChange={(e) => setUnderstanding(Number(e.target.value))}
                className="w-full accent-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Ödev Yükü ({workload}/5)
              </span>
              <input
                type="range"
                min={1}
                max={5}
                value={workload}
                onChange={(e) => setWorkload(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Sınav Kaygısı ({stress}/5)
              </span>
              <input
                type="range"
                min={1}
                max={5}
                value={stress}
                onChange={(e) => setStress(Number(e.target.value))}
                className="w-full accent-rose-500"
              />
            </label>
          </div>
          <input
            type="text"
            maxLength={240}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="İsteğe bağlı isimsiz not (ör. 'Bu hafta problem ödevleri biraz fazlaydı')"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </p>
          )}
          <GlassActionButton type="submit" variant="primary" size="xs" disabled={busy}>
            {busy ? 'Gönderiliyor...' : 'Anonim Gönder'}
          </GlassActionButton>
        </form>
      )}
    </section>
  );
}
