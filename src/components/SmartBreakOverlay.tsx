// src/components/SmartBreakOverlay.tsx
// D2: Akıllı Mola modu. Mola süresi boyunca uygulama içi gezinmeyi kilitler,
// göz dinlendirme (20-20-20 ve sonsuzluk bakışı) + boyun/omuz esnetme rehberi sunar.

import { useEffect, useRef, useState } from 'react';
import { Eye, HeartHandshake, PauseCircle, Sparkles, X } from 'lucide-react';
import type { FocusReflectionRating, ParentCheerBadge } from '../types/timecoach';
import {
  listParentCheers,
  markParentCheerSeen,
  V2_DATA_UPDATED_EVENT,
} from '../lib/v2Service';
import { formatTimerClock } from '../utils/focus';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
} from './GlassMotionControls';

export interface SmartBreakReflectionConfig {
  subject: string;
  topic?: string | null;
  onSave: (input: {
    rating: FocusReflectionRating;
    note: string;
    autoScheduleReview: boolean;
  }) => Promise<void>;
  onDismiss: () => void;
}

interface SmartBreakOverlayProps {
  isOpen: boolean;
  durationMinutes: number;
  subjectName?: string;
  studentId?: string | number;
  reflectionPrompt?: SmartBreakReflectionConfig | null;
  onFinishBreak: () => void;
}

type ExerciseTab = 'goz' | 'boyun';

export function SmartBreakOverlay({
  isOpen,
  durationMinutes,
  subjectName,
  studentId,
  reflectionPrompt,
  onFinishBreak,
}: SmartBreakOverlayProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(durationMinutes * 60);
  const [exerciseTab, setExerciseTab] = useState<ExerciseTab>('goz');
  const [breathPhase, setBreathPhase] = useState<'nefes_al' | 'tut' | 'ver'>('nefes_al');
  const [unreadCheer, setUnreadCheer] = useState<ParentCheerBadge | null>(null);
  const [reflRating, setReflRating] = useState<FocusReflectionRating | null>(null);
  const [reflNote, setReflNote] = useState('');
  const [reflAutoSchedule, setReflAutoSchedule] = useState(false);
  const [isSavingRefl, setIsSavingRefl] = useState(false);
  const onFinishBreakRef = useRef(onFinishBreak);

  useEffect(() => {
    onFinishBreakRef.current = onFinishBreak;
  }, [onFinishBreak]);

  useEffect(() => {
    if (!isOpen) return;
    setRemainingSeconds(Math.max(1, durationMinutes) * 60);
    const pullUnread = () => {
      const cheers = listParentCheers(studentId).filter((c) => !c.seenAt);
      if (cheers.length > 0) {
        setUnreadCheer(cheers[0]);
        markParentCheerSeen(cheers[0].id);
      }
    };
    setUnreadCheer(null);
    setReflRating(null);
    setReflNote('');
    setReflAutoSchedule(false);
    pullUnread();
    window.addEventListener(V2_DATA_UPDATED_EVENT, pullUnread);
    return () => window.removeEventListener(V2_DATA_UPDATED_EVENT, pullUnread);
  }, [durationMinutes, isOpen, studentId]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onFinishBreakRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let tick = 0;
    const phases: Array<'nefes_al' | 'tut' | 'ver'> = ['nefes_al', 'tut', 'ver'];
    const pTimer = window.setInterval(() => {
      tick = (tick + 1) % 3;
      setBreathPhase(phases[tick]);
    }, 4000);
    return () => window.clearInterval(pTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinishBreakRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const breathLabel =
    breathPhase === 'nefes_al'
      ? '4 saniye burundan yavaşça nefes al'
      : breathPhase === 'tut'
      ? 'Nefesini 4 saniye yumuşakça tut'
      : '6 saniyede omuzlarını düşürerek ver';

  return (
    <div
      onClick={() => onFinishBreakRef.current()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-break-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
        <div className="p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-400">
              <PauseCircle className="h-4 w-4" aria-hidden="true" />
              Akıllı Mola Kilidi Aktif
            </p>
            <h2
              id="smart-break-title"
              className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white"
            >
              {subjectName ? `${subjectName} Sonrası Yenilenme` : 'Zihin ve Göz Dinlendirme Molası'}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Mola bitene kadar uygulama sekmeleri kilitlidir; kısa video akışları yerine gözlerini ve boynunu dinlendir.
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-center dark:border-sky-500/40 dark:bg-[#0a1929]">
            <p className="text-[11px] font-medium text-sky-800 dark:text-sky-400">Kalan Mola</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {formatTimerClock(remainingSeconds)}
            </p>
          </div>
        </div>

        {unreadCheer && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <HeartHandshake className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <p className="font-bold">Velinden Mola Tebriği</p>
                <p>{unreadCheer.message}</p>
              </div>
            </div>
            <GlassInteractiveButton
              contentClassName="relative z-10 inline-flex items-center justify-center"
              onClick={() => setUnreadCheer(null)}
              aria-label="Veli mesajını gizle"
              className="rounded-md p-1.5 hover:bg-amber-200/60 dark:hover:bg-amber-900/40"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </GlassInteractiveButton>
          </div>
        )}

        {reflectionPrompt && (
          <div
            data-testid="smart-break-reflection"
            className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-2.5 dark:border-sky-500/30 dark:bg-sky-950/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                10 sn Öz-Değerlendirme · {reflectionPrompt.subject}
                {reflectionPrompt.topic ? ` (${reflectionPrompt.topic})` : ''}
              </p>
              <button
                type="button"
                onClick={reflectionPrompt.onDismiss}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Şimdi Geç
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'peki', label: 'Pekiydi' },
                { id: 'tekrar', label: 'Tekrar Gerekir' },
                { id: 'zorlandim', label: 'Zorlandım' },
              ] as const).map((opt) => (
                <GlassActionButton
                  key={opt.id}
                  type="button"
                  size="xs"
                  variant={reflRating === opt.id ? 'primary' : 'secondary'}
                  onClick={() => {
                    setReflRating(opt.id);
                    setReflAutoSchedule(opt.id !== 'peki');
                  }}
                >
                  {opt.label}
                </GlassActionButton>
              ))}
            </div>
            {reflRating && (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={reflNote}
                  onChange={(e) => setReflNote(e.target.value)}
                  placeholder="İsteğe bağlı 1 satır not (örn. Kök bulma adımı tekrar edilmeli)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {reflRating !== 'peki' ? (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={reflAutoSchedule}
                        onChange={(e) => setReflAutoSchedule(e.target.checked)}
                        className="accent-sky-600"
                      />
                      Yarın 30 dk kısa tekrar bloğu ekle
                    </label>
                  ) : (
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Harika! Konu akışın kaydedilecek.
                    </span>
                  )}
                  <GlassActionButton
                    type="button"
                    size="xs"
                    variant="emerald"
                    disabled={isSavingRefl}
                    onClick={async () => {
                      if (!reflRating || isSavingRefl) return;
                      setIsSavingRefl(true);
                      try {
                        await reflectionPrompt.onSave({
                          rating: reflRating,
                          note: reflNote.trim(),
                          autoScheduleReview: reflRating !== 'peki' && reflAutoSchedule,
                        });
                      } finally {
                        setIsSavingRefl(false);
                      }
                    }}
                  >
                    Değerlendirmeyi Kaydet
                  </GlassActionButton>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Egzersiz seçici */}
        <GlassSegmentedControl<ExerciseTab>
          ariaLabel="Mola egzersiz türü"
          layout="wrap"
          size="sm"
          value={exerciseTab}
          onChange={setExerciseTab}
          options={[
            {
              id: 'goz',
              label: (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Göz Egzersizi (20-20-20)
                </>
              ),
            },
            {
              id: 'boyun',
              label: (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Boyun &amp; Omuz Esnetme
                </>
              ),
            },
          ]}
        />

        {exerciseTab === 'goz' ? (
          <div className="grid gap-6 sm:grid-cols-12 items-center rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="sm:col-span-5 flex justify-center">
              <svg
                viewBox="0 0 180 120"
                className="h-32 w-44 text-sky-500"
                aria-label="Sonsuzluk göz takip animasyonu"
              >
                <path
                  d="M35,60 C35,32 75,32 90,60 C105,88 145,88 145,60 C145,32 105,32 90,60 C75,88 35,88 35,60 Z"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="4"
                />
                <circle r="7" fill="#0ea5e9">
                  <animateMotion
                    dur="6s"
                    repeatCount="indefinite"
                    path="M35,60 C35,32 75,32 90,60 C105,88 145,88 145,60 C145,32 105,32 90,60 C75,88 35,88 35,60 Z"
                  />
                </circle>
              </svg>
            </div>
            <div className="sm:col-span-7 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                20-20-20 Kuralı ve Sekiz Çizme
              </p>
              <p>1. Ekrandan başını kaldırıp en az 6 metre uzaktaki bir noktaya 20 saniye odaklan.</p>
              <p>2. Soldaki mavi noktayı başını oynatmadan sadece gözlerinle 4 tur takip et.</p>
              <p>3. 5 kez bilinçli ve yavaş şekilde göz kırpıp gözyaşı tabakasını tazele.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-12 items-center rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="sm:col-span-5 flex justify-center">
              <svg
                viewBox="0 0 160 130"
                className="h-32 w-40"
                aria-label="Boyun ve omuz esnetme rehberi"
              >
                <circle cx="80" cy="36" r="16" fill="#e2e8f0" stroke="#475569" strokeWidth="2.5">
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    values="-8 80 65; 8 80 65; -8 80 65"
                    dur="5s"
                    repeatCount="indefinite"
                  />
                </circle>
                <path
                  d="M45,104 C45,76 62,64 80,64 C98,64 115,76 115,104"
                  fill="#0ea5e9"
                  fillOpacity="0.25"
                  stroke="#0ea5e9"
                  strokeWidth="2.5"
                />
                <path
                  d="M42,88 Q80,74 118,88"
                  fill="none"
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="sm:col-span-7 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Masa Başı Boyun ve Sırt Açma (60 sn)
              </p>
              <p>1. Sağ kulağını sağ omzuna doğru yaklaştır, 15 sn bekle; sol tarafta tekrarla.</p>
              <p>2. İki omzunu kulaklarına doğru çekip arkaya doğru 5 büyük daire çiz.</p>
              <p>3. Ayağa kalkıp iki kolunu yukarı uzatarak omurganı dikleştir.</p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="min-w-0 flex-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Nefes Ritim Rehberi: {breathLabel}
          </p>
          <GlassActionButton
            type="button"
            variant="secondary"
            size="md"
            onClick={(e) => {
              e.stopPropagation();
              onFinishBreakRef.current();
            }}
          >
            Molayı Bitir ve Derse Dön
          </GlassActionButton>
        </div>
        </div>
      </div>
    </div>
  );
}
