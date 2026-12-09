// src/components/WeeklyPlannerView.tsx
// Haftalık ders programı, AI Koç pasif-gün bildirim bandı, manuel blok ekleme,
// haftalık müsaitlik penceresi ve ders saat hedefleri görünümü.

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Play, Plus, Trash2 } from 'lucide-react';
import type {
  CoachFeedback,
  CoachLog,
  StudyBlock,
  SubjectPreference,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import { DEFAULT_AVAILABILITY } from '../utils/demoSeed';

interface WeeklyPlannerViewProps {
  profile: UserProfile;
  blocks: StudyBlock[];
  analysis: WeeklyAnalysis;
  latestCoachLog: CoachLog | null;
  isBusy: boolean;
  scrollToConfigTrigger?: number;
  onStartFocus: (block: StudyBlock) => void;
  onAddBlock: (draft: {
    dersAdi: string;
    konuNotu: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk: number;
  }) => Promise<unknown>;
  onDeleteBlock: (blockId: number) => Promise<void>;
  onRespondCoach: (logId: number, feedback: CoachFeedback) => Promise<StudyBlock | null>;
  onSaveAvailabilityAndGenerate: (haftalikMusaitlik: WeeklyAvailability) => Promise<void>;
  onOpenCoachTab: () => void;
}

type FilterMode = 'today' | 'week' | 'completed';

const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
});

function toDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function WeeklyPlannerView({
  profile,
  blocks,
  analysis,
  latestCoachLog,
  isBusy,
  scrollToConfigTrigger = 0,
  onStartFocus,
  onAddBlock,
  onDeleteBlock,
  onRespondCoach,
  onSaveAvailabilityAndGenerate,
  onOpenCoachTab,
}: WeeklyPlannerViewProps) {
  const initialAvail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const configSectionRef = useRef<HTMLFormElement>(null);

  const [filter, setFilter] = useState<FilterMode>('week');
  const [showAddForm, setShowAddForm] = useState(false);
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [konuNotu, setKonuNotu] = useState('');
  const [sureDk, setSureDk] = useState(profile.oturumSuresiDk || 50);
  const [saat, setSaat] = useState('17:00');
  const [formError, setFormError] = useState<string | null>(null);

  // Haftalık Müsaitlik Penceresi & Dersler ve Haftalık Saat Hedefleri durumu
  const [musaitGunler, setMusaitGunler] = useState<number[]>(initialAvail.musaitGunler);
  const [baslangicSaati, setBaslangicSaati] = useState(initialAvail.baslangicSaati);
  const [bitisSaati, setBitisSaati] = useState(initialAvail.bitisSaati);
  const [dersler, setDersler] = useState<SubjectPreference[]>(initialAvail.dersler);
  const [sitelerText, setSitelerText] = useState(
    initialAvail.dikkatDagiticiSiteler.join(', ')
  );
  const [planConfigError, setPlanConfigError] = useState<string | null>(null);

  useEffect(() => {
    const avail = profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
    setMusaitGunler(avail.musaitGunler);
    setBaslangicSaati(avail.baslangicSaati);
    setBitisSaati(avail.bitisSaati);
    setDersler(avail.dersler);
    setSitelerText(avail.dikkatDagiticiSiteler.join(', '));
  }, [profile.haftalikMusaitlik]);

  useEffect(() => {
    if (scrollToConfigTrigger > 0) {
      configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToConfigTrigger]);

  const scrollToPlanConfig = () => {
    configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleDay = (idx: number) => {
    setMusaitGunler((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const addSubject = () => {
    setDersler((prev) => [
      ...prev,
      { dersAdi: 'Biyoloji', haftalikSaatHedefi: 2, oncelik: 'orta' },
    ]);
  };

  const removeSubject = (index: number) => {
    setDersler((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePlanConfigSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPlanConfigError(null);

    if (musaitGunler.length === 0) {
      setPlanConfigError('Haftalık program üretmek için en az bir müsait gün seçmelisin.');
      return;
    }
    const validSubjects = dersler.filter((d) => d.dersAdi.trim().length > 0);
    if (validSubjects.length === 0) {
      setPlanConfigError('En az bir ders eklemelisin.');
      return;
    }

    const parsedSites = sitelerText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await onSaveAvailabilityAndGenerate({
      musaitGunler,
      baslangicSaati,
      bitisSaati,
      dersler: validSubjects,
      dikkatDagiticiSiteler:
        parsedSites.length > 0 ? parsedSites : DEFAULT_AVAILABILITY.dikkatDagiticiSiteler,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const todayKey = toDayKey(new Date().toISOString());

  const showCoachBanner =
    latestCoachLog &&
    latestCoachLog.kullaniciTepkisi === null &&
    (latestCoachLog.tetikleyiciDurum === 'pasif_gun' || analysis.inactiveYesterday);

  const filteredBlocks = useMemo(() => {
    const sorted = [...blocks].sort(
      (a, b) =>
        new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );
    if (filter === 'today') {
      return sorted.filter((b) => toDayKey(b.baslangicZamani) === todayKey);
    }
    if (filter === 'completed') {
      return sorted.filter((b) => b.durum === 'tamamlandi');
    }
    return sorted;
  }, [blocks, filter, todayKey]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { label: string; items: StudyBlock[] }>();
    for (const block of filteredBlocks) {
      const key = toDayKey(block.baslangicZamani);
      const label = WEEKDAY_FORMATTER.format(new Date(block.baslangicZamani));
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(block);
      } else {
        groups.set(key, { label: key === todayKey ? `Bugün · ${label}` : label, items: [block] });
      }
    }
    return Array.from(groups.entries());
  }, [filteredBlocks, todayKey]);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!dersAdi.trim()) {
      setFormError('Lütfen bir ders adı girin.');
      return;
    }
    const [hh, mm] = saat.split(':').map(Number);
    const dt = new Date();
    dt.setHours(Number.isFinite(hh) ? hh : 17, Number.isFinite(mm) ? mm : 0, 0, 0);

    await onAddBlock({
      dersAdi: dersAdi.trim(),
      konuNotu: konuNotu.trim() || 'Planlı bireysel çalışma',
      baslangicZamani: dt.toISOString(),
      sureDk: Math.max(15, Math.min(120, Number(sureDk) || 50)),
      molaDk: profile.molaSuresiDk || 10,
    });

    setKonuNotu('');
    setShowAddForm(false);
  };

  const handleAcceptCoachAndStart = async () => {
    if (!latestCoachLog) return;
    const created = await onRespondCoach(latestCoachLog.logId, 'kabul_etti');
    if (created) {
      onStartFocus(created);
    }
  };

  return (
    <div className="space-y-8">
      {/* Başlık ve aksiyon özeti */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Haftalık Çalışma Programı
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showAddForm ? 'Formu Kapat' : 'Tek Blok Ekle'}
          </button>
          <button
            type="button"
            onClick={scrollToPlanConfig}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Müsaitlik &amp; Program Oluştur
          </button>
        </div>
      </div>

      {/* Pasif gün tespit edildiğinde empatik AI Koç bildirimi */}
      {showCoachBanner && latestCoachLog && (
        <section
          aria-label="AI Koç önerisi"
          className="rounded-xl border border-sky-200 bg-sky-50/70 p-6 dark:border-sky-500/30 dark:bg-sky-950/20"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-sky-800 dark:text-sky-400">
                AI Koç · Nazik Hatırlatma
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {latestCoachLog.uretilenMesaj}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleAcceptCoachAndStart}
                className="rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {latestCoachLog.onerilenSureDk ?? 25} dk Hafif Tekrara Başla
              </button>
              <button
                type="button"
                onClick={() => onRespondCoach(latestCoachLog.logId, 'ertele')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Daha Sonra
              </button>
              <button
                type="button"
                onClick={onOpenCoachTab}
                className="text-xs font-medium text-sky-700 dark:text-sky-400 underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                Analizi Gör
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4 sütunlu yalın KPI şeridi */}
      <section
        aria-label="Haftalık özet metrikleri"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] sm:grid-cols-4"
      >
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan Blok</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {blocks.filter((b) => b.durum === 'tamamlandi').length} / {blocks.length}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Son 7 Gün Odak</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {analysis.totalFocusedMinutes} dk
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Günlük Hedef</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {profile.gunlukHedefDk} dk
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#0d1017]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Dikkat Uyarısı</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {analysis.totalDistractionWarnings} kez
          </p>
        </div>
      </section>

      {/* Manuel tek blok ekleme formu */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Bugün İçin Yeni Çalışma Bloğu Ekle
          </h2>
          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
              {formError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label
                htmlFor="manual-ders"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Ders Adı
              </label>
              <input
                id="manual-ders"
                type="text"
                value={dersAdi}
                onChange={(e) => setDersAdi(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                placeholder="Örn: Matematik"
              />
            </div>
            <div>
              <label
                htmlFor="manual-saat"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Başlangıç Saati
              </label>
              <input
                id="manual-saat"
                type="time"
                value={saat}
                onChange={(e) => setSaat(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
            <div>
              <label
                htmlFor="manual-sure"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Süre (dk)
              </label>
              <input
                id="manual-sure"
                type="number"
                min={15}
                max={120}
                value={sureDk}
                onChange={(e) => setSureDk(Number(e.target.value))}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
            <div>
              <label
                htmlFor="manual-not"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Konu Notu
              </label>
              <input
                id="manual-not"
                type="text"
                value={konuNotu}
                onChange={(e) => setKonuNotu(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                placeholder="Örn: Türev tekrar"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:bg-[#161c28]"
            >
              İptal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Bloğu Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Segmente filtre düğmeleri */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Blok görünüm filtresi"
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
        >
          {(
            [
              { id: 'week', label: 'Tüm Hafta' },
              { id: 'today', label: 'Bugün' },
              { id: 'completed', label: 'Tamamlananlar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-sky-700 shadow-xs dark:bg-[#102538] dark:text-sky-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
          {filteredBlocks.length} çalışma bloğu listeleniyor
        </p>
      </div>

      {/* Çalışma blokları listesi */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Bu görünümde henüz çalışma bloğu yok
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Aşağıdaki haftalık müsaitlik ve ders hedeflerinden yerel kural motoruyla otomatik program üretebilir veya tek bir çalışma bloğu ekleyebilirsin.
          </p>
          <button
            type="button"
            onClick={scrollToPlanConfig}
            className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            Program Oluştur
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDay.map(([dayKey, group]) => (
            <section
              key={dayKey}
              className="rounded-xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#0d1017]"
            >
              <div className="border-b border-slate-100 px-5 py-3.5 dark:border-[#1f2633]">
                <h2 className="font-display text-sm font-semibold capitalize text-slate-900 dark:text-white">
                  {group.label}
                </h2>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#1f2633]">
                {group.items.map((block) => {
                  const isDone = block.durum === 'tamamlandi';
                  const sourceLabel =
                    block.kaynak === 'ai_oneri'
                      ? 'AI Koç Önerisi'
                      : block.kaynak === 'manuel'
                      ? 'Manuel'
                      : 'Kural Motoru';

                  return (
                    <div
                      key={block.blockId}
                      className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                            {block.dersAdi}
                          </h3>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              isDone
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isDone && (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isDone ? 'Tamamlandı' : 'Bekliyor'}
                          </span>
                        </div>

                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {block.konuNotu || 'Konu çalışması ve soru çözümü'}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          <span>{TIME_FORMATTER.format(new Date(block.baslangicZamani))}</span>
                          <span aria-hidden="true">·</span>
                          <span>{block.sureDk} dk çalışma</span>
                          <span aria-hidden="true">·</span>
                          <span>{block.molaDk} dk mola</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{sourceLabel}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onStartFocus(block)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap shrink-0 min-h-[40px]"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            Odaklan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteBlock(block.blockId)}
                          aria-label={`${block.dersAdi} bloğunu sil`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-red-700 dark:border-[#252d3d] dark:text-slate-400 dark:hover:bg-[#161c28] dark:hover:text-red-400 min-h-[40px] min-w-[40px]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Haftalık Müsaitlik Penceresi ve Dersler ve Haftalık Saat Hedefleri */}
      <form
        id="planner-config-section"
        ref={configSectionRef}
        onSubmit={handlePlanConfigSubmit}
        className="scroll-mt-24 space-y-6 pt-2"
      >
        {planConfigError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
          >
            {planConfigError}
          </div>
        )}

        {/* Müsait gün ve saatler */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Haftalık Müsaitlik Penceresi
          </h2>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Çalışabileceğin Günler
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {DAY_NAMES.map((name, idx) => {
                const selected = musaitGunler.includes(idx);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleDay(idx)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                      selected
                        ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-[#102538] dark:text-sky-300'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="planner-avail-start"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Başlangıç Saati
              </label>
              <input
                id="planner-avail-start"
                type="time"
                value={baslangicSaati}
                onChange={(e) => setBaslangicSaati(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
            <div>
              <label
                htmlFor="planner-avail-end"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Bitiş Saati
              </label>
              <input
                id="planner-avail-end"
                type="time"
                value={bitisSaati}
                onChange={(e) => setBitisSaati(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
          </div>
        </section>

        {/* Dersler ve dikkat dağıtıcı siteler */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Dersler ve Haftalık Saat Hedefleri
            </h2>
            <button
              type="button"
              onClick={addSubject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Ders Ekle
            </button>
          </div>

          <div className="space-y-3">
            {dersler.map((subj, idx) => (
              <div key={idx} className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <label
                    htmlFor={`planner-subj-name-${idx}`}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Ders Adı
                  </label>
                  <input
                    id={`planner-subj-name-${idx}`}
                    type="text"
                    value={subj.dersAdi}
                    onChange={(e) =>
                      setDersler((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, dersAdi: e.target.value } : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor={`planner-subj-hours-${idx}`}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Haftalık Saat
                  </label>
                  <input
                    id={`planner-subj-hours-${idx}`}
                    type="number"
                    min={1}
                    max={25}
                    value={subj.haftalikSaatHedefi}
                    onChange={(e) =>
                      setDersler((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, haftalikSaatHedefi: Number(e.target.value) }
                            : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor={`planner-subj-prio-${idx}`}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Öncelik
                  </label>
                  <select
                    id={`planner-subj-prio-${idx}`}
                    value={subj.oncelik}
                    onChange={(e) =>
                      setDersler((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                oncelik: e.target.value as SubjectPreference['oncelik'],
                              }
                            : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                  >
                    <option value="yuksek">Yüksek</option>
                    <option value="orta">Orta</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label={`${subj.dersAdi} dersini kaldır`}
                    onClick={() => removeSubject(idx)}
                    disabled={dersler.length <= 1}
                    className="rounded-lg border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50 hover:text-red-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:text-red-400 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label
              htmlFor="planner-blocked-sites"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Odak Modunda Uyarılacak Dikkat Dağıtıcı Siteler (virgülle ayır)
            </label>
            <input
              id="planner-blocked-sites"
              type="text"
              value={sitelerText}
              onChange={(e) => setSitelerText(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
            />
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isBusy}
            className="rounded-lg bg-sky-600 px-6 py-3 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60 min-h-[44px]"
          >
            {isBusy
              ? 'Program Oluşturuluyor...'
              : 'Kaydet ve Haftalık Programı Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
}
