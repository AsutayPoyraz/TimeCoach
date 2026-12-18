// src/components/FamilyAndTeacherExtras.tsx
// Veli ve Öğretmen ek koçluk araçları:
// - Veli: Karşılıklı "Ev Huzuru" Sınırları & Haftalık 2 Soruluk Ayna Kontrolü
// - Öğrenci: Aktif Ev Huzuru Sınırları Görüntüleme Şeridi
// - Öğretmen: Zümre / Ortak Sınav Çakışma Radarı

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarCheck2, Check, HeartHandshake, Plus, Trash2 } from 'lucide-react';
import {
  HOME_PEACE_BOUNDARY_PRESETS,
  detectCrossSubjectExamClashes,
  getParentMirrorFeedback,
  readCrossSubjectExams,
  readHomePeaceBoundaries,
  readParentMirrorHistory,
  saveCrossSubjectExams,
  saveHomePeaceBoundaries,
  saveParentMirrorEntry,
  type CrossSubjectExamItem,
} from '../utils/focusCoachingSuite3';
import { toYmdLocal } from '../utils/academicFeatures';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

export function HomePeaceBoundaryCard({
  studentKey,
  studentName,
}: {
  studentKey: string;
  studentName: string;
}) {
  const initial = useMemo(() => readHomePeaceBoundaries(studentKey), [studentKey]);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.selectedIds);
  const [customRule, setCustomRule] = useState(initial.customRule);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedIds(initial.selectedIds);
    setCustomRule(initial.customRule);
    setSavedNotice(null);
  }, [initial, studentKey]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <section
      aria-label="Karşılıklı ev huzuru sınırları"
      data-testid="home-peace-boundary-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
            <HeartHandshake className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Karşılıklı &ldquo;Ev Huzuru&rdquo; Sınırları · {studentName}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Yalnızca çalışma süresi değil, evde baskıyı azaltan ortak iletişim sınırlarını birlikte belirleyin.
          </p>
        </div>
        {savedNotice && (
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {savedNotice}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {HOME_PEACE_BOUNDARY_PRESETS.map((preset) => {
          const active = selectedIds.includes(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => toggleId(preset.id)}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors min-h-[48px] ${
                active
                  ? 'border-emerald-300 bg-emerald-50/75 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100'
                  : 'border-slate-200 bg-white/60 text-slate-700 hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
              }`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {active && <Check className="h-3 w-3" aria-hidden="true" />}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{preset.label}</span>
                <span className="mt-0.5 block text-[11px] opacity-80">{preset.detail}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={customRule}
          onChange={(e) => setCustomRule(e.target.value)}
          placeholder="Özel aile sınırı (ör. Pazar öğleden sonra serbest zaman)"
          className="flex-1 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton
          variant="primary"
          size="sm"
          data-testid="save-home-peace-btn"
          onClick={() => {
            saveHomePeaceBoundaries(studentKey, { selectedIds, customRule });
            setSavedNotice('Ev huzuru sınırları kaydedildi.');
            if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
            noticeTimerRef.current = window.setTimeout(() => setSavedNotice(null), 3000);
          }}
        >
          Sınırları Kaydet
        </GlassActionButton>
      </div>
    </section>
  );
}

export function ParentWeeklyMirrorCard({ parentUid }: { parentUid: string }) {
  const weekKey = useMemo(() => {
    const now = new Date();
    const mon = new Date(now);
    mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return toYmdLocal(mon);
  }, []);

  const [history, setHistory] = useState(() => readParentMirrorHistory(parentUid));
  const current = history.find((h) => h.weekKey === weekKey);
  const [curiosityScore, setCuriosityScore] = useState<1 | 2 | 3>(current?.curiosityScore ?? 2);
  const [nudgeBalance, setNudgeBalance] = useState<'low' | 'balanced' | 'high'>(
    current?.nudgeBalance ?? 'balanced'
  );
  const [note, setNote] = useState(current?.note ?? '');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const mirrorTimerRef = useRef<number | null>(null);
  const feedback = getParentMirrorFeedback({ curiosityScore, nudgeBalance });

  useEffect(() => {
    return () => {
      if (mirrorTimerRef.current !== null) window.clearTimeout(mirrorTimerRef.current);
    };
  }, []);

  return (
    <section
      aria-label="Haftalık veli empati ayna kontrolü"
      data-testid="parent-weekly-mirror-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Haftalık Veli Ayna Kontrolü (2 Soru)
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Bu haftaki iletişim tonunu yargısızca değerlendirmek için yalnızca sana özel kısa bir duraklama alanı.
          </p>
        </div>
        {savedNotice && (
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {savedNotice}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            1. Bu hafta baskı yerine merakla destek olabildim mi?
          </p>
          <GlassSegmentedControl<'1' | '2' | '3'>
            ariaLabel="Destek tonu"
            roleMode="group"
            size="xs"
            value={String(curiosityScore) as '1' | '2' | '3'}
            onChange={(val) => setCuriosityScore(Number(val) as 1 | 2 | 3)}
            options={[
              { id: '1', label: 'Zorlandım' },
              { id: '2', label: 'Dengeliydi' },
              { id: '3', label: 'Destekleyici' },
            ]}
          />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            2. Hatırlatma sıklığım nasıldı?
          </p>
          <GlassSegmentedControl<'low' | 'balanced' | 'high'>
            ariaLabel="Hatırlatma sıklığı"
            roleMode="group"
            size="xs"
            value={nudgeBalance}
            onChange={setNudgeBalance}
            options={[
              { id: 'low', label: 'Az' },
              { id: 'balanced', label: 'Dengeli' },
              { id: 'high', label: 'Biraz Fazla' },
            ]}
          />
        </div>
      </div>

      <p className="rounded-xl border border-sky-200 bg-sky-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-sky-950 dark:border-sky-500/35 dark:bg-sky-950/30 dark:text-sky-100">
        {feedback}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Kendine kısa bir not (opsiyonel)"
          className="flex-1 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton
          variant="secondary"
          size="sm"
          onClick={() => {
            const next = saveParentMirrorEntry(parentUid, {
              weekKey,
              curiosityScore,
              nudgeBalance,
              note,
            });
            setHistory(next);
            setSavedNotice('Ayna notu kaydedildi.');
            if (mirrorTimerRef.current !== null) window.clearTimeout(mirrorTimerRef.current);
            mirrorTimerRef.current = window.setTimeout(() => setSavedNotice(null), 3000);
          }}
        >
          {current ? 'Bu Haftayı Güncelle' : 'Ayna Notunu Kaydet'}
        </GlassActionButton>
      </div>
    </section>
  );
}

export function StudentHomePeaceStrip({ studentKey }: { studentKey: string }) {
  const state = useMemo(() => readHomePeaceBoundaries(studentKey), [studentKey]);
  const activeLabels = HOME_PEACE_BOUNDARY_PRESETS.filter((p) =>
    state.selectedIds.includes(p.id)
  ).map((p) => p.label);
  if (state.customRule) activeLabels.push(state.customRule);
  if (activeLabels.length === 0) return null;

  return (
    <div
      data-testid="student-home-peace-strip"
      className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 px-4 py-2.5 text-xs text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-100"
    >
      <span className="font-semibold">Aile Ev Huzuru Anlaşması: </span>
      <span>{activeLabels.join(' · ')}</span>
    </div>
  );
}

export function CrossSubjectExamClashRadar({ teacherUid }: { teacherUid: string }) {
  const [items, setItems] = useState<CrossSubjectExamItem[]>(() =>
    readCrossSubjectExams(teacherUid)
  );
  const [dersAdi, setDersAdi] = useState('');
  const [baslik, setBaslik] = useState('');
  const [tarih, setTarih] = useState(() => toYmdLocal(new Date(Date.now() + 3 * 86_400_000)));
  const [tur, setTur] = useState<'yazili' | 'proje' | 'deneme'>('yazili');

  const weeks = useMemo(() => detectCrossSubjectExamClashes(items), [items]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!dersAdi.trim() || !baslik.trim() || !tarih) return;
    const next: CrossSubjectExamItem[] = [
      ...items,
      {
        id: `cx-${Date.now()}`,
        dersAdi: dersAdi.trim(),
        baslik: baslik.trim(),
        tarih,
        tur,
      },
    ];
    setItems(next);
    saveCrossSubjectExams(teacherUid, next);
    setDersAdi('');
    setBaslik('');
  };

  const handleDelete = (id: string) => {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    saveCrossSubjectExams(teacherUid, next);
  };

  return (
    <section
      aria-label="Zümre ortak sınav çakışma radarı"
      data-testid="cross-subject-clash-radar"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div>
        <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
          <CalendarCheck2 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          Zümre / Ortak Sınav Çakışma Radarı
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Diğer branşların yazılı, proje ve deneme tarihlerini ekleyerek aynı haftada öğrencilere aşırı yük binmesini önleyin.
        </p>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <input
          type="text"
          value={dersAdi}
          onChange={(e) => setDersAdi(e.target.value)}
          placeholder="Ders (ör. Fizik)"
          required
          className="sm:col-span-3 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="text"
          value={baslik}
          onChange={(e) => setBaslik(e.target.value)}
          placeholder="Sınav/Proje adı"
          required
          className="sm:col-span-3 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="date"
          value={tarih}
          onChange={(e) => setTarih(e.target.value)}
          required
          className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white dark:[color-scheme:dark]"
        />
        <select
          value={tur}
          onChange={(e) => setTur(e.target.value as 'yazili' | 'proje' | 'deneme')}
          aria-label="Değerlendirme türü"
          className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="yazili">Yazılı</option>
          <option value="proje">Proje</option>
          <option value="deneme">Deneme</option>
        </select>
        <GlassActionButton type="submit" variant="primary" size="xs" className="sm:col-span-2">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ekle
        </GlassActionButton>
      </form>

      {weeks.length === 0 ? (
        <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
          Ortak haftalık çakışma kontrolü için henüz yazılı veya proje tarihi eklenmedi.
        </p>
      ) : (
        <div className="space-y-2.5">
          {weeks.map((week) => (
            <div
              key={week.weekStartYmd}
              className={`rounded-xl border p-3.5 space-y-2 ${
                week.severity === 'heavy'
                  ? 'border-red-300 bg-red-50/65 dark:border-red-500/40 dark:bg-red-950/25'
                  : week.severity === 'warning'
                    ? 'border-amber-300 bg-amber-50/65 dark:border-amber-500/40 dark:bg-amber-950/25'
                    : 'border-slate-200 bg-white/60 dark:border-[#1f2633] dark:bg-[#07090d]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  {week.severity !== 'ok' && (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  )}
                  {week.weekLabel} · {week.items.length} değerlendirme
                </span>
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300">{week.advice}</p>
              <ul className="divide-y divide-slate-200/70 dark:divide-[#1f2633]">
                {week.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span>
                      <strong>{item.dersAdi}</strong> · {item.baslik} ·{' '}
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {item.tarih}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`${item.baslik} kaydını sil`}
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
