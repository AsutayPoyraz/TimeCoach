// src/components/SmartOnboardingWizardModal.tsx
// 60 Saniyede Akıllı Kurulum Sihirbazı (3 adımlı modal):
// 1. Sınıf Düzeyi + Sınav + Hedef Bölüm
// 2. Günlük Çalışma Dakikası + Zirve Enerji Zamanı + Öncelikli 2 Zayıf Ders
// 3. Kişiselleştirilmiş Program & Hedef Net Önizlemesi ve Tek Tıkla Uygulama

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/timecoach';
import { GRADE_OPTIONS } from '../utils/aiCatalog';
import {
  ONBOARDING_DEPARTMENT_PRESETS,
  ONBOARDING_EXAM_OPTIONS,
  buildSmartOnboardingPlan,
  getEnergySlotScheduleWindow,
  getSubjectChoicesForOnboarding,
  getSuggestedExamForGrade,
  markOnboardingCompleted,
  type OnboardingEnergySlot,
  type OnboardingTargetGoal,
  type SmartOnboardingPlanResult,
} from '../utils/onboardingWizard';
import { formatTime24h } from '../utils/timeFormat';
import { GlassActionButton, GlassPanelTransition } from './GlassMotionControls';

interface SmartOnboardingWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  isBusy?: boolean;
  onApplyPlan: (plan: SmartOnboardingPlanResult) => Promise<void>;
}

const ENERGY_SLOTS: OnboardingEnergySlot[] = ['sabah', 'ogle', 'aksam'];
const MINUTE_PRESETS = [90, 150, 210, 240];

export function SmartOnboardingWizardModal({
  isOpen,
  onClose,
  profile,
  isBusy = false,
  onApplyPlan,
}: SmartOnboardingWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sinifDuzeyi, setSinifDuzeyi] = useState<string>(profile.sinifDuzeyi || '11. Sınıf');
  const [hedefSinav, setHedefSinav] = useState<string>(profile.hedefSinav || 'YKS (TYT + AYT)');
  const [examManuallySet, setExamManuallySet] = useState(false);
  const [targetGoal, setTargetGoal] = useState<OnboardingTargetGoal>(() =>
    profile.sinifDuzeyi?.startsWith('8.') || profile.hedefSinav?.toUpperCase().includes('LGS')
      ? 'fen_lisesi'
      : 'muhendislik'
  );
  const [dailyMinutes, setDailyMinutes] = useState<number>(
    Math.max(60, Math.min(300, profile.gunlukHedefDk || 150))
  );
  const [energySlot, setEnergySlot] = useState<OnboardingEnergySlot>(
    profile.haftalikMusaitlik?.peakEnergySlot === 'sabah' ||
      profile.haftalikMusaitlik?.peakEnergySlot === 'ogle' ||
      profile.haftalikMusaitlik?.peakEnergySlot === 'aksam'
      ? profile.haftalikMusaitlik.peakEnergySlot
      : 'aksam'
  );
  const [weakSubjects, setWeakSubjects] = useState<string[]>(['Matematik']);
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const subjectChoices = useMemo(
    () => getSubjectChoicesForOnboarding(sinifDuzeyi, hedefSinav, targetGoal),
    [sinifDuzeyi, hedefSinav, targetGoal]
  );

  useEffect(() => {
    setWeakSubjects((prev) => {
      const valid = prev.filter((s) => subjectChoices.includes(s));
      if (valid.length > 0) return valid;
      return subjectChoices.slice(0, 1);
    });
  }, [subjectChoices]);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setApplyError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApplying) {
        markOnboardingCompleted(profile.uid);
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isApplying, isOpen, onClose, profile.uid]);

  const previewPlan = useMemo(
    () =>
      buildSmartOnboardingPlan({
        sinifDuzeyi,
        hedefSinav,
        targetGoal,
        dailyMinutes,
        energySlot,
        weakSubjects,
      }),
    [sinifDuzeyi, hedefSinav, targetGoal, dailyMinutes, energySlot, weakSubjects]
  );

  if (!isOpen) return null;

  const handleToggleWeakSubject = (subject: string) => {
    setWeakSubjects((prev) => {
      if (prev.includes(subject)) {
        return prev.filter((s) => s !== subject);
      }
      if (prev.length >= 2) {
        return [prev[1], subject];
      }
      return [...prev, subject];
    });
  };

  const handleDismiss = () => {
    if (isApplying) return;
    markOnboardingCompleted(profile.uid);
    onClose();
  };

  const handleApply = async () => {
    if (isApplying || isBusy) return;
    setApplyError(null);
    setIsApplying(true);
    try {
      await onApplyPlan(previewPlan);
      markOnboardingCompleted(profile.uid);
      onClose();
    } catch (err) {
      setApplyError(
        err instanceof Error ? err.message : 'Akıllı program uygulanırken bir hata oluştu.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-onboarding-title"
      data-testid="smart-onboarding-wizard"
    >
      <div className="tc-glass-panel w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl">
        <div className="h-[3px] w-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500" />

        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-4 dark:border-[#1f2633]">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              60 Saniyede Akıllı Kurulum · Adım {step}/3
            </p>
            <h2
              id="smart-onboarding-title"
              className="mt-1 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
            >
              Sana Özel Haftalık Planını Hazırlayalım
            </h2>
          </div>
          <button
            type="button"
            aria-label="Kurulum sihirbazını kapat"
            onClick={handleDismiss}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1a2230] dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* İlerleme çubuğu */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-50/80 px-6 py-2.5 dark:bg-[#070b12]">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-sky-600 dark:bg-sky-400' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-6 py-5 space-y-5">
          <GlassPanelTransition key={`onboarding-step-${step}`}>
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="onb-grade-select"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Sınıf Düzeyin
                    </label>
                    <select
                      id="onb-grade-select"
                      value={sinifDuzeyi}
                      onChange={(e) => {
                        const nextGrade = e.target.value;
                        setSinifDuzeyi(nextGrade);
                        if (!examManuallySet) {
                          const suggested = getSuggestedExamForGrade(nextGrade);
                          setHedefSinav(suggested);
                          if (suggested === 'LGS') setTargetGoal('fen_lisesi');
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
                    >
                      {GRADE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="onb-exam-select"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Ana Sınav Hedefin
                    </label>
                    <select
                      id="onb-exam-select"
                      value={hedefSinav}
                      onChange={(e) => {
                        setExamManuallySet(true);
                        setHedefSinav(e.target.value);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
                    >
                      {ONBOARDING_EXAM_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Hedef Bölüm veya Odak Alanın
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {ONBOARDING_DEPARTMENT_PRESETS.map((preset) => {
                      const active = targetGoal === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`onb-goal-${preset.id}`}
                          onClick={() => {
                            setTargetGoal(preset.id);
                            if (preset.id === 'fen_lisesi') {
                              setHedefSinav('LGS');
                            } else if (preset.id !== 'genel') {
                              setHedefSinav(preset.recommendedExam);
                            }
                          }}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            active
                              ? 'border-sky-500 bg-sky-50/90 ring-1 ring-sky-500/40 dark:border-sky-400 dark:bg-sky-950/40'
                              : 'border-slate-200 bg-white/80 hover:border-sky-300 dark:border-[#252d3d] dark:bg-[#0b1018]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {preset.label}
                            </span>
                            <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                              {preset.recommendedNet} Net
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#252d3d] dark:bg-[#090d14]">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="onb-daily-minutes"
                      className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                    >
                      <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                      Günlük Çalışma Süren
                    </label>
                    <span className="font-mono-tabular text-sm font-bold text-sky-700 dark:text-sky-300">
                      {dailyMinutes} dk / gün
                    </span>
                  </div>
                  <input
                    id="onb-daily-minutes"
                    type="range"
                    min={60}
                    max={300}
                    step={15}
                    value={dailyMinutes}
                    onChange={(e) => setDailyMinutes(Number(e.target.value))}
                    className="mt-3 w-full accent-sky-600"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {MINUTE_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDailyMinutes(m)}
                        className={`rounded-xl border px-3 py-1 font-mono-tabular text-xs font-semibold transition ${
                          dailyMinutes === m
                            ? 'border-sky-500 bg-sky-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#111622] dark:text-slate-200'
                        }`}
                      >
                        {m} dk
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                    <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    Zihnin En Açık Olduğu Saat Dilimi
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {ENERGY_SLOTS.map((slot) => {
                      const info = getEnergySlotScheduleWindow(slot);
                      const active = energySlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          data-testid={`onb-energy-${slot}`}
                          onClick={() => setEnergySlot(slot)}
                          className={`rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-sky-500 bg-sky-50/90 ring-1 ring-sky-500/40 dark:border-sky-400 dark:bg-sky-950/40'
                              : 'border-slate-200 bg-white/80 hover:border-sky-300 dark:border-[#252d3d] dark:bg-[#0b1018]'
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {info.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            Zor dersler buraya alınır
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Öncelik Vermek İstediğin En Fazla 2 Zayıf Ders
                    </p>
                    <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                      {weakSubjects.length}/2 seçili
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {subjectChoices.map((subj) => {
                      const selected = weakSubjects.includes(subj);
                      return (
                        <button
                          key={subj}
                          type="button"
                          data-testid={`onb-subject-${subj}`}
                          onClick={() => handleToggleWeakSubject(subj)}
                          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                            selected
                              ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#0b1018] dark:text-slate-200'
                          }`}
                        >
                          {selected ? `✓ ${subj}` : subj}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 dark:border-emerald-500/35 dark:bg-emerald-950/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <Target className="h-4 w-4" aria-hidden="true" />
                      {previewPlan.targetGoalLabel} Plan Özeti
                    </p>
                    <span className="rounded-lg bg-emerald-600/15 px-2.5 py-0.5 font-mono-tabular text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      Hedef: {previewPlan.recommendedNet} Net
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                    {previewPlan.summaryLines.map((line) => (
                      <li key={line} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Haftalık Ders Saat Dağılımı
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {previewPlan.haftalikMusaitlik.dersler.map((d) => (
                      <div
                        key={d.dersAdi}
                        className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs dark:border-[#252d3d] dark:bg-[#0b1018]"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                          <span>{d.dersAdi}</span>
                          <span className="font-mono-tabular text-sky-700 dark:text-sky-300">
                            {d.haftalikSaatHedefi} sa
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {d.oncelik === 'yuksek'
                            ? 'Yüksek öncelik'
                            : d.oncelik === 'orta'
                              ? 'Orta öncelik'
                              : 'Dengeli tekrar'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Otomatik Eklenecek Öncelik Blokları
                  </p>
                  <div className="space-y-2">
                    {previewPlan.starterBlocks.map((b) => (
                      <div
                        key={`${b.dersAdi}-${b.baslangicZamani}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs dark:border-sky-500/30 dark:bg-sky-950/25"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {b.dersAdi}
                          </span>
                          <span className="ml-2 text-slate-600 dark:text-slate-300">
                            {b.konuNotu}
                          </span>
                        </div>
                        <span className="font-mono-tabular font-semibold text-sky-800 dark:text-sky-300">
                          {formatTime24h(b.baslangicZamani)} · {b.sureDk} dk
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {applyError && (
                  <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
                    {applyError}
                  </p>
                )}
              </div>
            )}
          </GlassPanelTransition>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/70 px-6 py-4 dark:border-[#1f2633] dark:bg-[#070b12]">
          <div>
            {step > 1 ? (
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                disabled={isApplying}
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Geri
              </GlassActionButton>
            ) : (
              <button
                type="button"
                onClick={handleDismiss}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Daha Sonra Kur
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <GlassActionButton
                type="button"
                variant="primary"
                size="md"
                data-testid="smart-onboarding-next-btn"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              >
                Devam Et
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            ) : (
              <GlassActionButton
                type="button"
                variant="emerald"
                size="md"
                disabled={isApplying || isBusy}
                data-testid="smart-onboarding-apply-btn"
                onClick={() => void handleApply()}
              >
                {isApplying ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                {isApplying ? 'Program Kuruluyor...' : 'Programı Kur ve Uygula'}
              </GlassActionButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
