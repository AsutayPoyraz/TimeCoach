// src/components/TeacherPack8Tools.tsx
// Öğretmen yeni modülleri:
// #5 Sınıfın En Çok Takıldığı Konular (İsimsiz Ders Gündemi)
// #6 Günlük Sınıf Ödev Kotası Uyarıcısı

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookOpenCheck, CalendarClock, ArrowRight } from 'lucide-react';
import type {
  ClassGroupSummary,
  TeacherStudentDetail,
} from '../types/timecoach';
import { fetchClassCommonTraps } from '../utils/powerSuiteSync';
import {
  aggregateClassCommonTraps,
  computeDailyHomeworkQuota,
  type CommonTrapTopicItem,
} from '../utils/featurePack8';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// #5 Sınıfın En Çok Takıldığı Konular (İsimsiz Ders Gündemi)
// ===========================================================================

export function ClassCommonTrapsAgendaCard({
  classGroups,
  selectedGroupId,
  studentDetailsById,
  onAssignTopicBlock,
}: {
  classGroups: ClassGroupSummary[];
  selectedGroupId: number | 'all';
  studentDetailsById: Record<number, TeacherStudentDetail | null | undefined>;
  onAssignTopicBlock?: (params: {
    grupId: number;
    dersAdi: string;
    konuNotu: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }) => Promise<unknown>;
}) {
  const targetGroup =
    selectedGroupId !== 'all'
      ? classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0]
      : classGroups[0];

  const [serverTopics, setServerTopics] = useState<CommonTrapTopicItem[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');

  useEffect(() => {
    if (!targetGroup) return;
    let active = true;
    void fetchClassCommonTraps<CommonTrapTopicItem>(targetGroup.grupId).then((res) => {
      if (active) setServerTopics(res);
    });
    return () => {
      active = false;
    };
  }, [targetGroup?.grupId]);

  const demoTopics = useMemo(() => {
    if (!targetGroup) return [];
    const cards: Array<{ dersAdi: string; konu: string; stage?: number }> = [];
    for (const member of targetGroup.uyeler ?? []) {
      const detail = studentDetailsById[member.userId];
      for (const c of detail?.yanlisKutusuOzeti?.sonKartlar ?? []) {
        cards.push({ dersAdi: c.dersAdi, konu: c.konu, stage: c.stage });
      }
    }
    return aggregateClassCommonTraps(cards, 6);
  }, [targetGroup, studentDetailsById]);

  if (!targetGroup) return null;

  const topics = serverTopics !== null ? serverTopics : demoTopics;

  const handleAssignAgenda = async (item: CommonTrapTopicItem) => {
    if (!onAssignTopicBlock) return;
    setBusyKey(item.key);
    setNotice(null);
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(17, 0, 0, 0);
      await onAssignTopicBlock({
        grupId: targetGroup.grupId,
        dersAdi: item.dersAdi,
        konuNotu: `Sınıf Tekrar Gündemi: ${item.konu}`,
        baslangicZamani: tomorrow.toISOString(),
        sureDk: Math.max(25, Math.min(45, item.suggestedAgendaMinutes + 15)),
        molaDk: 5,
      });
      setNoticeTone('success');
      setNotice(
        `“${item.dersAdi} — ${item.konu}” (${targetGroup.grupAdi}) için sınıf tekrar bloğu olarak atandı.`
      );
    } catch {
      setNoticeTone('error');
      setNotice('Sınıf tekrar bloğu atanamadı. Lütfen tekrar deneyin.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section
      aria-label="Sınıfın en çok takıldığı konular"
      data-testid="class-common-traps-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Sınıfın En Çok Takıldığı Konular ({targetGroup.grupAdi})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Öğrenci isimleri gösterilmeden yanlış kutularındaki ortak konuları ders anlatım gündemine dönüştürür.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300">
          İsimsiz Toplu Özet
        </span>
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

      {topics.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bu sınıfta henüz ortak biriken yanlış konusu bulunmuyor; öğrenciler yanlış kartı ekledikçe gündem burada oluşacak.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {topics.map((item) => (
            <article
              key={item.key}
              className="rounded-xl border border-slate-200 bg-white/80 p-3 flex flex-col justify-between gap-2 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="block truncate text-slate-900 dark:text-white">
                      {item.konu}
                    </strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.dersAdi}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    {item.count} kart
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.teachingTip}</p>
              </div>
              {onAssignTopicBlock && (
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={busyKey === item.key}
                  onClick={() => void handleAssignAgenda(item)}
                >
                  {busyKey === item.key ? 'Atanıyor...' : `Sınıfa Tekrar Bloğu Ata`}
                </GlassActionButton>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #6 Günlük Sınıf Ödev Kotası Uyarıcısı
// ===========================================================================

export function DailyHomeworkQuotaCard({
  classGroups,
  onUpdateAssignment,
}: {
  classGroups: ClassGroupSummary[];
  onUpdateAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string;
    sonTarih?: string | null;
  }) => Promise<void>;
}) {
  const [selectedGroupId, setSelectedGroupId] = useState<number>(
    () => classGroups[0]?.grupId ?? 0
  );
  const [dailyLimit, setDailyLimit] = useState(90);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');

  useEffect(() => {
    if (!selectedGroupId && classGroups[0]?.grupId) {
      setSelectedGroupId(classGroups[0].grupId);
    }
  }, [classGroups, selectedGroupId]);

  const activeGroup =
    classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0] ?? null;

  const buckets = useMemo(
    () => computeDailyHomeworkQuota(activeGroup?.assignments ?? [], dailyLimit),
    [activeGroup?.assignments, dailyLimit]
  );

  if (!activeGroup) return null;

  const handleShiftOne = async (
    item: (typeof buckets)[number]['assignments'][number],
    targetDate: string
  ) => {
    if (!onUpdateAssignment) return;
    setBusyId(item.odevId);
    setNotice(null);
    try {
      await onUpdateAssignment({
        odevId: item.odevId,
        baslik: item.baslik,
        aciklama: item.aciklama ?? undefined,
        sonTarih: targetDate,
      });
      setNoticeTone('success');
      setNotice(`“${item.baslik}” ödevi daha hafif olan ${targetDate} tarihine kaydırıldı.`);
    } catch {
      setNoticeTone('error');
      setNotice('Ödev tarihi güncellenemedi. Lütfen tekrar deneyin.');
    } finally {
      setBusyId(null);
    }
  };

  const overloadedCount = buckets.filter((b) => b.status === 'asiri').length;

  return (
    <section
      aria-label="Günlük sınıf ödev kotası uyarıcısı"
      data-testid="daily-homework-quota-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Günlük Sınıf Ödev Kotası Uyarıcısı
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Ödevlerin tek günde yığılmasını önler; günlük kota ({dailyLimit} dk) aşılınca tek tıkla kaydırma önerir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Kota kontrol sınıfı"
            value={activeGroup.grupId}
            onChange={(e) => setSelectedGroupId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {classGroups.map((g) => (
              <option key={g.grupId} value={g.grupId}>
                {g.grupAdi}
              </option>
            ))}
          </select>
          <select
            aria-label="Günlük ödev süresi limiti"
            value={dailyLimit}
            onChange={(e) => setDailyLimit(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            <option value={60}>Kota: 60 dk/gün</option>
            <option value={90}>Kota: 90 dk/gün</option>
            <option value={120}>Kota: 120 dk/gün</option>
          </select>
        </div>
      </div>

      {overloadedCount > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2 text-xs font-medium text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/30 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {overloadedCount} günde tahmini ödev yükü günlük kotayı ({dailyLimit} dk) aşıyor.
          </span>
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

      {buckets.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bu sınıfta son tarihi olan ödev henüz yok.
        </p>
      ) : (
        <div className="space-y-2.5 text-xs">
          {buckets.slice(0, 7).map((bucket) => {
            const pct = Math.min(100, Math.round((bucket.totalMinutes / dailyLimit) * 100));
            const barCls =
              bucket.status === 'asiri'
                ? 'bg-rose-500'
                : bucket.status === 'yogun'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            return (
              <div
                key={bucket.dateYmd}
                className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono-tabular text-slate-900 dark:text-white">
                    {bucket.dateYmd} · {bucket.assignments.length} ödev
                  </strong>
                  <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                    ~{bucket.totalMinutes} / {dailyLimit} dk
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                  <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                </div>
                {bucket.status === 'asiri' && bucket.suggestedShiftDate && onUpdateAssignment && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-rose-700 dark:text-rose-300 truncate">
                      Öneri: “{bucket.assignments[bucket.assignments.length - 1].baslik}” ödevini{' '}
                      {bucket.suggestedShiftDate} gününe al
                    </span>
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={busyId === bucket.assignments[bucket.assignments.length - 1].odevId}
                      onClick={() =>
                        void handleShiftOne(
                          bucket.assignments[bucket.assignments.length - 1],
                          bucket.suggestedShiftDate!
                        )
                      }
                    >
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      Kaydır
                    </GlassActionButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
