// src/components/StudentGrowthExtras.tsx
// Öğrenci gelişim ve strateji kartları:
// - Konu "Unutma / Soğuma" Risk Radarı
// - Çözüm Sırası Stratejisi Kıyaslayıcısı
// - Son 7 Gün Sınav Sabahı Biyoritim Uyum Planı

import { useMemo, useState } from 'react';
import { ArrowDownUp, CalendarPlus, Flame, Sunrise } from 'lucide-react';
import type {
  CurriculumTopicStatus,
  FocusSession,
  MistakeCard,
  TrialExamRecord,
} from '../types/timecoach';
import {
  analyzeSolutionOrderStrategies,
  buildExamMorningBioPlan,
  buildTopicCoolingRadar,
  markTopicTouchedToday,
  readTopicTouchMap,
} from '../utils/focusCoachingSuite3';
import { GlassActionButton } from './GlassMotionControls';

export function TopicCoolingRadarCard({
  userUid,
  curriculumStatus,
  sessions,
  mistakeCards,
  sinifDuzeyi,
  hedefSinav,
  onAddFreshnessBlock,
}: {
  userUid: string;
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  sessions: FocusSession[];
  mistakeCards: MistakeCard[];
  sinifDuzeyi: string;
  hedefSinav: string;
  onAddFreshnessBlock: (dersAdi: string, konu: string, sureDk: number) => Promise<void>;
}) {
  const [touchVersion, setTouchVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const items = useMemo(() => {
    void touchVersion;
    return buildTopicCoolingRadar({
      curriculumStatus,
      sessions,
      mistakeCards,
      topicTouchDates: readTopicTouchMap(userUid),
      sinifDuzeyi,
      hedefSinav,
    });
  }, [curriculumStatus, hedefSinav, mistakeCards, sessions, sinifDuzeyi, touchVersion, userUid]);

  return (
    <section
      aria-label="Konu unutma ve soğuma risk radarı"
      data-testid="topic-cooling-radar"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
            <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            Konu Unutma / Soğuma Radarı
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Tamamlandı veya tekrar gerekli işaretli konuların son dokunma tarihine göre sessiz erime riskini izler.
          </p>
        </div>
        {notice && (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {notice}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
          Müfredat haritasında konuları &ldquo;Tamamlandı&rdquo; veya &ldquo;Tekrar Gerekli&rdquo; olarak işaretlediğinde unutma riski burada takip edilir.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {items.slice(0, 6).map((item) => {
            const toneClass =
              item.coolingLevel === 'stale'
                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/35 dark:bg-amber-950/25'
                : item.coolingLevel === 'cooling'
                  ? 'border-sky-200 bg-sky-50/60 dark:border-sky-500/30 dark:bg-sky-950/20'
                  : 'border-emerald-200 bg-emerald-50/55 dark:border-emerald-500/30 dark:bg-emerald-950/20';

            return (
              <div
                key={item.topicId}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 ${toneClass}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{item.dersAdi}</span>
                    <span className="font-mono-tabular font-semibold">
                      {item.coolingLabel} · {item.daysSinceLastTouch} gün
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                    {item.konu}
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <GlassActionButton
                    variant="secondary"
                    size="xs"
                    onClick={async () => {
                      try {
                        await onAddFreshnessBlock(item.dersAdi, item.konu, item.suggestedDurationMin);
                        markTopicTouchedToday(userUid, item.topicId);
                        setTouchVersion((v) => v + 1);
                        setNotice(`${item.konu} için ${item.suggestedDurationMin} dk tazelik bloğu eklendi.`);
                      } catch {
                        setNotice('Tazelik bloğu eklenemedi. Lütfen tekrar dene.');
                      }
                    }}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.suggestedDurationMin} dk Tazelik Bloğu
                  </GlassActionButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function SolutionOrderStrategyCard({ exams }: { exams: TrialExamRecord[] }) {
  const stats = useMemo(() => analyzeSolutionOrderStrategies(exams), [exams]);

  return (
    <section
      aria-label="Çözüm sırası stratejisi kıyaslayıcısı"
      data-testid="solution-order-strategy-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div>
        <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
          <ArrowDownUp className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          Çözüm Sırası Stratejisi Kıyaslayıcısı
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Deneme eklerken seçtiğin ders çözüm sırasına göre ortalama ve en yüksek net performansını karşılaştırır.
        </p>
      </div>

      {stats.length === 0 ? (
        <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
          Yeni bir deneme eklerken &ldquo;Çözüm Sırası&rdquo; seçersen hangi sıralamanın sende daha yüksek net getirdiğini burada kıyaslayabiliriz.
        </p>
      ) : (
        <div className="space-y-2">
          {stats.map((row) => (
            <div
              key={row.orderKey}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 text-xs ${
                row.isBest
                  ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-950/25'
                  : 'border-slate-200 bg-white/60 dark:border-[#1f2633] dark:bg-[#07090d]'
              }`}
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">{row.orderLabel}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {row.examCount} deneme{row.isBest ? ' · Şu an en verimli sıra' : ''}
                </p>
              </div>
              <div className="font-mono-tabular text-right">
                <p className="font-bold text-slate-900 dark:text-white">Ort: {row.avgNet} Net</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">En iyi: {row.bestNet}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ExamMorningBioPlanCard({ targetExam }: { targetExam: string }) {
  const [currentWake, setCurrentWake] = useState('09:30');
  const plan = useMemo(
    () => buildExamMorningBioPlan({ targetExam, currentWakeTime: currentWake }),
    [currentWake, targetExam]
  );

  return (
    <section
      aria-label="Son 7 gün sınav sabahı biyoritim uyum planı"
      data-testid="exam-morning-bio-plan"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
            <Sunrise className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            Son 7 Gün Sınav Sabahı Biyoritim Planı
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Sınav başlangıcı ({plan.examStartTime}) için ideal uyanma hedefi:{' '}
            <strong className="font-mono-tabular text-slate-900 dark:text-white">
              {plan.targetWakeTime}
            </strong>
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <span>Şu anki uyanma saatin</span>
          <input
            type="time"
            value={currentWake}
            onChange={(e) => setCurrentWake(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white dark:[color-scheme:dark]"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {plan.steps.map((step) => (
          <div
            key={step.dayOffset}
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1.5 text-[11px] dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <p className="font-semibold text-sky-800 dark:text-sky-300">{step.label}</p>
            <p className="font-mono-tabular text-slate-900 dark:text-white">
              Uyan: <strong>{step.wakeTime}</strong>
            </p>
            <p className="font-mono-tabular text-slate-600 dark:text-slate-400">
              Uyku: {step.sleepTime}
            </p>
            <p className="font-mono-tabular text-slate-600 dark:text-slate-400">
              İlk soru: {step.firstStudyTime}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
