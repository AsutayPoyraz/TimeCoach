// src/components/RoleWowTools.tsx
// Öğretmen, Öğrenci Sınıf ve Veli yüksek etki özellikleri:
// 5) Sınıf İçi Anonim Takım Sprinti (5 Dk Bayrak Yarışı — TeacherClassSprintCard & StudentClassSprintCard)
// 6) Veli Empati Testi ("Çocuğunun Baskısını 2 Dakika Yaşa" — ParentEmpathyChallengeCard)

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  HeartHandshake,
  RefreshCw,
  Send,
  Trophy,
  Zap,
} from 'lucide-react';
import type { ClassGroupSummary } from '../types/timecoach';
import { formatMmSs } from '../utils/featurePack11';
import {
  CLASS_SPRINT_TOPICS,
  evaluateParentEmpathySession,
  PARENT_EMPATHY_QUESTIONS,
} from '../utils/featurePackWow';
import {
  fetchClassSprint,
  startTeacherClassSprint,
  submitStudentClassSprint,
  type ClassTeamSprintState,
} from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// 5A) Öğretmen: Sınıf İçi Anonim Takım Sprinti Yönetimi
// ===========================================================================

export function TeacherClassSprintCard({
  classGroups,
  selectedGroupId,
}: {
  classGroups: ClassGroupSummary[];
  selectedGroupId: number | 'all';
}) {
  const activeGroup = useMemo(() => {
    if (selectedGroupId !== 'all') {
      const exact = classGroups.find((g) => g.grupId === selectedGroupId);
      if (exact) return exact;
    }
    return classGroups[0] ?? null;
  }, [classGroups, selectedGroupId]);

  const [selectedTopicId, setSelectedTopicId] = useState(CLASS_SPRINT_TOPICS[0].id);
  const [sprint, setSprint] = useState<ClassTeamSprintState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadSprint = useCallback(async () => {
    if (!activeGroup) return;
    setIsLoading(true);
    try {
      const data = await fetchClassSprint(activeGroup.grupId, 1);
      setSprint(data);
    } finally {
      setIsLoading(false);
    }
  }, [activeGroup]);

  useEffect(() => {
    void loadSprint();
  }, [loadSprint]);

  useEffect(() => {
    if (!activeGroup) return;
    const targetGrupId = activeGroup.grupId;
    const onWsEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string; payload?: { grupId?: number; sprint?: ClassTeamSprintState } }>).detail;
      if (
        detail?.type === 'class_sprint:updated' &&
        Number(detail.payload?.grupId) === targetGrupId &&
        detail.payload?.sprint
      ) {
        setSprint(detail.payload.sprint);
      }
    };
    window.addEventListener('timecoach-ws-event', onWsEvent);
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('timecoach_sprint_live');
        bc.onmessage = (msg) => {
          if (msg.data?.grupId === targetGrupId && msg.data?.sprint) {
            setSprint(msg.data.sprint as ClassTeamSprintState);
          }
        };
      }
    } catch {
      bc = null;
    }
    return () => {
      window.removeEventListener('timecoach-ws-event', onWsEvent);
      bc?.close();
    };
  }, [activeGroup]);

  if (!activeGroup) return null;

  const selectedTopic =
    CLASS_SPRINT_TOPICS.find((t) => t.id === selectedTopicId) ?? CLASS_SPRINT_TOPICS[0];

  const handleLaunchSprint = async () => {
    setStatusMessage(null);
    setIsLoading(true);
    try {
      const res = await startTeacherClassSprint(activeGroup.grupId, {
        topicId: selectedTopic.id,
        dersAdi: selectedTopic.dersAdi,
        konu: selectedTopic.konu,
        durationMin: 5,
      });
      if (!res.ok || !res.sprint) {
        setStatusMessage(res.error || 'Takım sprinti başlatılamadı.');
        return;
      }
      setSprint(res.sprint);
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('timecoach_sprint_live');
          bc.postMessage({ grupId: activeGroup.grupId, sprint: res.sprint });
          bc.close();
        }
      } catch {
        // yoksay
      }
      setStatusMessage(`${activeGroup.grupAdi} için 5 dk anonim bayrak yarışı başlatıldı!`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section
      data-testid="teacher-class-sprint-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Flag className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Sınıf İçi Anonim Takım Sprinti (5 Dk Bayrak Yarışı)
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Canlı
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeGroup.grupAdi} sınıfını isim göstermeden Takım A ve Takım B olarak eşleştirip hızlı konu yarışması başlat.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadSprint()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Skoru Yenile
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Sprint Konusu
          </label>
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            aria-label="Sınıf sprint konusu"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {CLASS_SPRINT_TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.dersAdi} · {t.konu} ({t.questions.length} soru)
              </option>
            ))}
          </select>
        </div>

        <GlassActionButton
          type="button"
          onClick={() => void handleLaunchSprint()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Zap className="h-4 w-4" />
          5 Dk Takım Sprinti Başlat
        </GlassActionButton>
      </div>

      {statusMessage && (
        <p className="mt-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {statusMessage}
        </p>
      )}

      {sprint && (
        <div
          data-testid="teacher-sprint-scoreboard"
          className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              Aktif Tur: {sprint.dersAdi} · {sprint.konu}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              İsimler gizlidir — salt takım puanları görünür
            </span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-800/60 dark:bg-sky-950/35">
              <div className="text-xs font-bold text-sky-900 dark:text-sky-200">Takım A (Mavi)</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-sky-700 dark:text-sky-300">
                  {sprint.teamA.score} puan
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {sprint.teamA.submissions} katkı
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/35">
              <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Takım B (Zümrüt)
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {sprint.teamB.score} puan
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {sprint.teamB.submissions} katkı
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 5B) Öğrenci: Sınıf İçi Anonim Takım Sprinti Katılım Kartı
// ===========================================================================

export function StudentClassSprintCard({
  classGroups,
  studentSeed,
}: {
  classGroups: ClassGroupSummary[];
  studentSeed: number;
}) {
  const [selectedGroupId, setSelectedGroupId] = useState<number>(() => classGroups[0]?.grupId ?? 0);
  const [sprint, setSprint] = useState<ClassTeamSprintState | null>(null);
  const [quizRunning, setQuizRunning] = useState(false);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeGroup = useMemo(
    () => classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0] ?? null,
    [classGroups, selectedGroupId]
  );

  const loadSprint = useCallback(async () => {
    if (!activeGroup) return;
    const data = await fetchClassSprint(activeGroup.grupId, studentSeed);
    setSprint(data);
  }, [activeGroup, studentSeed]);

  useEffect(() => {
    void loadSprint();
  }, [loadSprint]);

  useEffect(() => {
    if (!activeGroup) return;
    const targetGrupId = activeGroup.grupId;
    const onWsEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string; payload?: { grupId?: number; sprint?: ClassTeamSprintState } }>).detail;
      if (
        detail?.type === 'class_sprint:updated' &&
        Number(detail.payload?.grupId) === targetGrupId &&
        detail.payload?.sprint
      ) {
        setSprint((prev) => ({
          ...detail.payload!.sprint!,
          myTeam: prev?.myTeam ?? detail.payload!.sprint!.myTeam,
          alreadySubmitted: prev?.alreadySubmitted ?? detail.payload!.sprint!.alreadySubmitted,
        }));
      }
    };
    window.addEventListener('timecoach-ws-event', onWsEvent);
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('timecoach_sprint_live');
        bc.onmessage = (msg) => {
          if (msg.data?.grupId === targetGrupId && msg.data?.sprint) {
            setSprint((prev) => ({
              ...(msg.data.sprint as ClassTeamSprintState),
              myTeam: prev?.myTeam,
              alreadySubmitted: prev?.alreadySubmitted,
            }));
          }
        };
      }
    } catch {
      bc = null;
    }
    return () => {
      window.removeEventListener('timecoach-ws-event', onWsEvent);
      bc?.close();
    };
  }, [activeGroup]);

  useEffect(() => {
    if (!quizRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [quizRunning]);

  if (!activeGroup) return null;

  const topic =
    CLASS_SPRINT_TOPICS.find((t) => t.id === sprint?.topicId) ?? CLASS_SPRINT_TOPICS[0];

  const handleStartQuiz = () => {
    setFeedback(null);
    setQuestionIdx(0);
    setCorrectCount(0);
    setElapsedSec(0);
    setQuizRunning(true);
  };

  const handleAnswer = async (optIdx: number) => {
    if (!sprint) return;
    const q = topic.questions[questionIdx];
    const nextCorrect = correctCount + (optIdx === q.correctIndex ? 1 : 0);
    setCorrectCount(nextCorrect);

    if (questionIdx + 1 < topic.questions.length) {
      setQuestionIdx((prev) => prev + 1);
      return;
    }

    setQuizRunning(false);
    setSubmitting(true);
    try {
      const res = await submitStudentClassSprint(activeGroup.grupId, {
        sprintId: sprint.sprintId,
        correctCount: nextCorrect,
        elapsedSec: Math.max(5, elapsedSec),
        fallbackSeed: studentSeed,
      });
      if (!res.ok || !res.sprint) {
        setFeedback(res.error || 'Skor gönderilemedi.');
        return;
      }
      setSprint(res.sprint);
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('timecoach_sprint_live');
          bc.postMessage({ grupId: activeGroup.grupId, sprint: res.sprint });
          bc.close();
        }
      } catch {
        // yoksay
      }
      setFeedback(
        `Harika! ${nextCorrect}/${topic.questions.length} doğru ile Takım ${
          res.team ?? res.sprint.myTeam ?? 'A'
        } hanesine +${res.earnedPoints ?? 0} puan kazandırdın.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      data-testid="student-class-sprint-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Sınıf Takım Sprinti (Anonim Bayrak Yarışı)
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Canlı
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              İsmin görünmeden takımın için hızlı soruları çöz ve sınıf skor tabelasını öne taşı.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {classGroups.length > 1 && (
            <select
              value={activeGroup.grupId}
              onChange={(e) => setSelectedGroupId(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {classGroups.map((g) => (
                <option key={g.grupId} value={g.grupId}>
                  {g.grupAdi}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadSprint()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yenile
          </button>
        </div>
      </div>

      {!sprint ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 p-4 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
          Öğretmenin <strong>{activeGroup.grupAdi}</strong> sınıfı için yeni bir takım sprinti başlattığında burada canlı bayrak yarışı açılacak.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div
              className={`rounded-2xl border p-3.5 ${
                sprint.myTeam === 'A'
                  ? 'border-sky-400 bg-sky-50/90 dark:border-sky-600 dark:bg-sky-950/40'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                <span>Takım A (Mavi)</span>
                {sprint.myTeam === 'A' && <span>Senin Takımın</span>}
              </div>
              <div className="mt-1 text-xl font-extrabold text-sky-700 dark:text-sky-300">
                {sprint.teamA.score} puan ({sprint.teamA.submissions} tur)
              </div>
            </div>

            <div
              className={`rounded-2xl border p-3.5 ${
                sprint.myTeam === 'B'
                  ? 'border-emerald-400 bg-emerald-50/90 dark:border-emerald-600 dark:bg-emerald-950/40'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span>Takım B (Zümrüt)</span>
                {sprint.myTeam === 'B' && <span>Senin Takımın</span>}
              </div>
              <div className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                {sprint.teamB.score} puan ({sprint.teamB.submissions} tur)
              </div>
            </div>
          </div>

          {feedback && (
            <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              {feedback}
            </p>
          )}

          {!quizRunning ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-xs">
                <p className="font-bold text-slate-900 dark:text-white">
                  Konu: {sprint.dersAdi} · {sprint.konu}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  {sprint.alreadySubmitted
                    ? 'Bu sprint turuna katkını tamamladın!'
                    : `${topic.questions.length} hızlı soruyu çözerek takımına puan kazandır.`}
                </p>
              </div>
              {!sprint.alreadySubmitted && (
                <GlassActionButton
                  type="button"
                  disabled={submitting}
                  onClick={handleStartQuiz}
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Zap className="h-4 w-4" />
                  Bayrağı Al ve Çöz
                </GlassActionButton>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/25">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span>
                  Soru {questionIdx + 1} / {topic.questions.length}
                </span>
                <span className="font-mono">Süre: {formatMmSs(elapsedSec)}</span>
              </div>
              <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                {topic.questions[questionIdx].question}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {topic.questions[questionIdx].options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAnswer(idx)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {String.fromCharCode(65 + idx)}) {opt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 6) Veli Empati Testi ("Çocuğunun Baskısını 2 Dakika Yaşa")
// ===========================================================================

export function ParentEmpathyChallengeCard({
  studentName,
  studentUserId,
  onSendSupportMessage,
}: {
  studentName: string;
  studentUserId: number;
  onSendSupportMessage?: (params: {
    ogrenciUserId?: number | null;
    ogrenciAdSoyad?: string | null;
    baslik?: string | null;
    icerik: string;
  }) => Promise<void>;
}) {
  const [started, setStarted] = useState(false);
  const [qIndex, setQIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [countdownSec, setCountdownSec] = useState(60);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [sendingNote, setSendingNote] = useState(false);

  useEffect(() => {
    if (!started || finished || selectedOpt !== null) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [started, finished, selectedOpt]);

  const currentQ = PARENT_EMPATHY_QUESTIONS[qIndex];

  const handleSelectOption = (idx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(idx);
    if (idx === currentQ.correctIndex) {
      setCorrectCount((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (qIndex + 1 >= PARENT_EMPATHY_QUESTIONS.length) {
      setFinished(true);
      setSelectedOpt(null);
      return;
    }
    setQIndex((prev) => prev + 1);
    setSelectedOpt(null);
    setCountdownSec(60);
  };

  const handleStart = () => {
    setStarted(true);
    setFinished(false);
    setQIndex(0);
    setCorrectCount(0);
    setElapsedSec(0);
    setCountdownSec(60);
    setSelectedOpt(null);
    setSentNote(false);
  };

  const summary = useMemo(
    () =>
      evaluateParentEmpathySession({
        correctCount,
        elapsedSec: Math.max(3, elapsedSec),
      }),
    [correctCount, elapsedSec]
  );

  return (
    <section
      data-testid="parent-empathy-card"
      className="rounded-3xl border border-rose-200/80 bg-white p-6 shadow-sm dark:border-rose-900/50 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Veli Empati Testi (&ldquo;Çocuğunun Baskısını 2 Dakika Yaşa&rdquo;)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {studentName} her denemede 80+ saniyede bir benzer sorular çözüyor. 3 kısa soruyla sınav baskısını birebir hissedin.
            </p>
          </div>
        </div>

        {started && !finished && (
          <div className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono">{formatMmSs(countdownSec)}</span>
          </div>
        )}
      </div>

      {!started && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/60 bg-rose-50/70 p-4 dark:border-rose-900/40 dark:bg-rose-950/25">
          <p className="max-w-xl text-xs text-rose-950 dark:text-rose-200">
            Sınav stresi yalnızca bilgi değil süre yönetimi baskısıdır. 3 soruluk bu mini deneyim, evde daha sakin destek dili kurmanıza yardımcı olur.
          </p>
          <GlassActionButton
            type="button"
            onClick={handleStart}
            className="rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
          >
            2 Dakikalık Empati Testini Başlat
          </GlassActionButton>
        </div>
      )}

      {started && !finished && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
            <span>
              Soru {qIndex + 1} / {PARENT_EMPATHY_QUESTIONS.length} · {currentQ.dersAdi}
            </span>
            <span>Toplam Süre: {elapsedSec} sn</span>
          </div>

          <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">{currentQ.question}</p>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOpt === idx;
              const isRight = idx === currentQ.correctIndex;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSelectOption(idx)}
                  disabled={selectedOpt !== null}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    selectedOpt === null
                      ? 'border-slate-200 bg-white text-slate-800 hover:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                      : isRight
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : isSelected
                          ? 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
                          : 'border-slate-200 bg-white/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}) {opt}
                </button>
              );
            })}
          </div>

          {selectedOpt !== null && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <p className="text-xs text-slate-700 dark:text-slate-300">{currentQ.explanation}</p>
              <button
                type="button"
                onClick={handleNext}
                className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-rose-600 dark:hover:bg-rose-500"
              >
                {qIndex + 1 >= PARENT_EMPATHY_QUESTIONS.length ? 'Empati Raporunu Gör' : 'Sonraki Soru'}
              </button>
            </div>
          )}
        </div>
      )}

      {finished && (
        <div
          data-testid="parent-empathy-result"
          className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50/80 p-4 dark:border-emerald-800 dark:bg-emerald-950/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Empati Deneyiminiz Tamamlandı · %{summary.accuracyPct} İsabet · Ort.{' '}
                {summary.avgSecPerQuestion} sn/soru
              </p>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                {summary.empathyMessage}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/80 pt-3 dark:border-emerald-800/50">
            <button
              type="button"
              onClick={handleStart}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Tekrar Dene
            </button>

            {onSendSupportMessage && !sentNote && (
              <GlassActionButton
                type="button"
                disabled={sendingNote}
                onClick={async () => {
                  setSendingNote(true);
                  try {
                    await onSendSupportMessage({
                      ogrenciUserId: studentUserId,
                      ogrenciAdSoyad: studentName,
                      baslik: 'Veli Empati Notu',
                      icerik: `${studentName} için süre baskısı empati testini tamamladım; sürecinde baskı değil sakin destek vermeye hazırım.`,
                    });
                    setSentNote(true);
                  } finally {
                    setSendingNote(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" />
                Öğretmenle Destek Mesajı Paylaş
              </GlassActionButton>
            )}

            {sentNote && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Destek notunuz iletildi!
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
