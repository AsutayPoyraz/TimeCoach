// src/components/ClassMasteryHeatmap.tsx
// Sınıf Konu Hakimiyeti Isı Haritası (Mastery Heatmap):
// Satırlarda öğrenciler, sütunlarda müfredat konuları. <40 kırmızı, 40-74 sarı, >=75 yeşil.
// Düşük skorlu bir konu başlığına veya hücreye tıklanınca tek tıkla "Telafi Paketi Üret" aksiyonu açılır.

import { useMemo, useState } from 'react';
import { Clock, Grid3X3, Sparkles } from 'lucide-react';
import { buildClassMasteryHeatmapData } from '../lib/v2Service';
import type {
  ClassGroupSummary,
  MasteryHeatmapTopicCol,
  TeacherStudentDetail,
} from '../types/timecoach';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

export interface RemedialOpenTarget {
  subject: string;
  topicId: string;
  topicName: string;
  strugglingStudents: Array<{ userId: number; adSoyad: string }>;
}

interface ClassMasteryHeatmapProps {
  students: Array<{ userId: number; adSoyad: string }>;
  classGroups?: ClassGroupSummary[];
  studentDetailsById?: Record<number, TeacherStudentDetail | undefined>;
  onOpenRemedialBuilder: (target: RemedialOpenTarget) => void;
  onOpenExitTicket?: (target: RemedialOpenTarget) => void;
}

function getScoreBadgeClasses(score: number): string {
  if (score < 40) {
    return 'tc-heatmap-low border-red-300 bg-red-100/85 text-red-950 hover:bg-red-200/80 dark:border-red-500/40 dark:bg-red-950/45 dark:text-red-200 dark:hover:bg-red-950/70';
  }
  if (score < 75) {
    return 'tc-heatmap-mid border-amber-300 bg-amber-100/80 text-amber-950 hover:bg-amber-200/80 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/65';
  }
  return 'tc-heatmap-high border-emerald-300 bg-emerald-100/75 text-emerald-950 hover:bg-emerald-200/75 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-950/60';
}

export function ClassMasteryHeatmap({
  students,
  classGroups = [],
  studentDetailsById = {},
  onOpenRemedialBuilder,
  onOpenExitTicket,
}: ClassMasteryHeatmapProps) {
  const heatmap = useMemo(
    () => buildClassMasteryHeatmapData(students, { classGroups, studentDetailsById }),
    [classGroups, studentDetailsById, students]
  );

  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => {
    const defaultCol = heatmap.topics.find((col) =>
      heatmap.rows.some((r) => (r.scoresByTopic[col.topicId]?.score ?? 100) < 40)
    );
    return defaultCol?.topicId ?? heatmap.topics[0]?.topicId ?? '';
  });

  const selectedCol: MasteryHeatmapTopicCol | undefined =
    heatmap.topics.find((t) => t.topicId === selectedTopicId) ?? heatmap.topics[0];

  const selectedSummary = useMemo(() => {
    if (!selectedCol) {
      return { avgScore: 0, struggling: [] as Array<{ userId: number; adSoyad: string }> };
    }
    const scores = heatmap.rows.map((r) => r.scoresByTopic[selectedCol.topicId]?.score ?? 0);
    const avgScore =
      scores.length > 0 ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length) : 0;
    const struggling = heatmap.rows
      .filter((r) => (r.scoresByTopic[selectedCol.topicId]?.score ?? 100) < 75)
      .map((r) => ({ userId: r.studentId, adSoyad: r.studentName }));
    return { avgScore, struggling };
  }, [heatmap.rows, selectedCol]);

  return (
    <section
      aria-label="Sınıf konu hakimiyeti ısı haritası"
      className="tc-glass-panel rounded-2xl p-6 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Grid3X3 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Sınıf Konu Hakimiyeti Isı Haritası
            </h2>
            <span
              data-testid="heatmap-data-source-badge"
              className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300"
            >
              {heatmap.hasRealSignals
                ? `Canlı öğrenci verisi · ${heatmap.liveCellCount} hücre güncellendi`
                : 'Başlangıç profili (ödev ve müfredat verisi geldikçe canlı güncellenir)'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Kırmızı (%0–39) veya sarı (%40–74) hücrelere tıklayarak o konu için tek tıkla 25 dk telafi paketi üretin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="tc-heatmap-low inline-flex items-center gap-1 rounded border border-red-300 bg-red-100 px-2 py-0.5 text-red-900 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200">
            &lt; %40 Kritik
          </span>
          <span className="tc-heatmap-mid inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-2 py-0.5 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200">
            %40–74 Gelişim
          </span>
          <span className="tc-heatmap-high inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200">
            ≥ %75 Hakim
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1f2633]">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d]">
              <th className="sticky left-0 z-10 min-w-[160px] border-r border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-200">
                Öğrenci
              </th>
              {heatmap.topics.map((col) => {
                const isSelected = selectedCol?.topicId === col.topicId;
                return (
                  <th key={col.topicId} className="min-w-[130px] p-2 align-top">
                    <GlassInteractiveButton
                      isActive={isSelected}
                      activeLayoutId="heatmap-selected-col"
                      activePillClassName="border border-sky-600 bg-sky-50 dark:border-sky-400 dark:bg-[#102538]"
                      contentClassName="relative z-10 w-full text-left"
                      onClick={() => setSelectedTopicId(col.topicId)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                        isSelected
                          ? 'border-sky-600 text-sky-950 dark:border-sky-400 dark:text-white'
                          : 'border-transparent hover:border-slate-300 hover:bg-white dark:hover:border-[#252d3d] dark:hover:bg-[#11161f]'
                      }`}
                    >
                      <span className="block text-[11px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-400">
                        {col.subject}
                      </span>
                      <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-100">
                        {col.topicName}
                      </span>
                    </GlassInteractiveButton>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-[#1f2633]">
            {heatmap.rows.map((row) => (
              <tr key={row.studentId} className="bg-white dark:bg-[#0d1017]">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-semibold text-slate-900 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-white">
                  {row.studentName}
                </td>
                {heatmap.topics.map((col) => {
                  const cell = row.scoresByTopic[col.topicId] ?? { score: 0, mistakeCount: 0 };
                  const isColSelected = selectedCol?.topicId === col.topicId;
                  return (
                    <td key={col.topicId} className="p-2">
                      <GlassInteractiveButton
                        onClick={() => setSelectedTopicId(col.topicId)}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 font-mono-tabular transition ${getScoreBadgeClasses(
                          cell.score
                        )} ${isColSelected ? 'ring-2 ring-sky-500/70 ring-offset-1 dark:ring-offset-[#0d1017]' : ''}`}
                      >
                        <span className="text-xs font-bold">%{cell.score}</span>
                        <span className="text-[11px] font-medium opacity-85">
                          {cell.mistakeCount} hata
                        </span>
                      </GlassInteractiveButton>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedCol && (
        <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-sky-500/35 dark:bg-[#101c2a]">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">
              Seçili Konu: {selectedCol.subject} · {selectedCol.topicName}{' '}
              <span className="font-mono-tabular text-sky-800 dark:text-sky-300">
                (Sınıf Ort. %{selectedSummary.avgScore})
              </span>
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              {selectedSummary.struggling.length > 0
                ? `%75 altı zorlanan ${selectedSummary.struggling.length} öğrenci: ${selectedSummary.struggling
                    .map((s) => s.adSoyad)
                    .join(', ')}`
                : 'Bu konuda tüm öğrenciler %75 yeterlilik eşiğinin üzerinde.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenExitTicket && (
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                onClick={() =>
                  onOpenExitTicket({
                    subject: selectedCol.subject,
                    topicId: selectedCol.topicId,
                    topicName: selectedCol.topicName,
                    strugglingStudents: selectedSummary.struggling,
                  })
                }
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                5 Dk Çıkış Testi Üret
              </GlassActionButton>
            )}
            <GlassActionButton
              type="button"
              variant="sky"
              size="md"
              onClick={() =>
                onOpenRemedialBuilder({
                  subject: selectedCol.subject,
                  topicId: selectedCol.topicId,
                  topicName: selectedCol.topicName,
                  strugglingStudents: selectedSummary.struggling,
                })
              }
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Telafi Paketi Üret (5 Soru + 25 Dk Blok)
            </GlassActionButton>
          </div>
        </div>
      )}
    </section>
  );
}
