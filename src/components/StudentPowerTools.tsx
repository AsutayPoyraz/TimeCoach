// src/components/StudentPowerTools.tsx
// Öğrenci Paneli Yeni Özellikler (#1 Flashcard, #2 Optik Form Provası, #3 Kaynak/Kitap Takibi, #4 Formül Kağıdı & Mini Not Çekmecesi).

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  History,
  Layers,
  Lock,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Send,
  StickyNote,
  Timer,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CurriculumTopicStatus,
  MistakeCard,
  TrialExamType,
} from '../types/timecoach';
import {
  type FlashcardItem,
  type FlashcardRating,
  type OpticalChoice,
  type OpticalHistoryEntry,
  type PaceLapEntry,
  type StudyBookResource,
  type SubjectNoteSheet,
  buildOpticalSections,
  buildOpticalWrongNumbers,
  buildPrintableFormulaSheetHtml,
  calcBookProgressPct,
  computeOpticalExamSummary,
  computePaceStats,
  generateFlashcardsFromSources,
  getLocalDateKey,
  isFlashcardDue,
  parseOpticalAnswerKey,
  rateFlashcardSM2,
  readPowerJson,
  writePowerJson,
} from '../utils/powerSuite';
import { fetchPowerSuiteScopeResult, savePowerSuiteScope } from '../utils/powerSuiteSync';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

const SUBJECT_OPTIONS = [
  'Matematik',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Türkçe',
  'Edebiyat',
  'Tarih',
  'Coğrafya',
  'İngilizce',
  'Geometri',
];

function speakTurkish(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'tr-TR';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  } catch {
    // sessiz geç
  }
}

// ============================================================
// #1: Sesli / Flashcard Konu Kartları (SM-2 Aktif Hatırlama)
// ============================================================

export function FlashcardsPanel({
  userUid,
  mistakeCards,
  curriculumStatus,
}: {
  userUid: string;
  mistakeCards: MistakeCard[];
  curriculumStatus: Record<string, CurriculumTopicStatus>;
}) {
  const storageKey = `timecoach_flashcards_v1_${userUid}`;
  const [cards, setCards] = useState<FlashcardItem[]>(() => {
    const saved = readPowerJson<FlashcardItem[]>(storageKey, []);
    if (saved.length > 0) return saved;
    return generateFlashcardsFromSources({
      existing: [
        {
          id: 'fc-seed-1',
          dersAdi: 'Matematik',
          front: 'Yerel ekstremum noktalarında türevin işareti nasıl değişir?',
          back: 'Yerel maksimumda (+) → (−), yerel minimumda (−) → (+) şeklinde işaret değiştirir.',
          source: 'custom',
          intervalDays: 1,
          easeFactor: 2.5,
          repetitions: 0,
          dueAt: new Date().toISOString(),
        },
        {
          id: 'fc-seed-2',
          dersAdi: 'Fizik',
          front: 'İnce kenarlı mercekte cisim 2F noktasındaysa görüntü nerede oluşur?',
          back: 'Diğer tarafta 2F noktasında, gerçek, ters ve cisimle aynı boyda oluşur.',
          source: 'custom',
          intervalDays: 1,
          easeFactor: 2.5,
          repetitions: 0,
          dueAt: new Date().toISOString(),
        },
      ],
      mistakeCards,
      curriculumStatus,
    });
  });
  const [flipped, setFlipped] = useState(false);
  const [dueOnly, setDueOnly] = useState(false);
  const [newSubject, setNewSubject] = useState('Matematik');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const loadedKeyRef = useRef(storageKey);
  const hydratedKeyRef = useRef<string | null>(null);
  const skipNextSaveRef = useRef(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    hydratedKeyRef.current = null;
    userMutatedRef.current = false;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      skipNextSaveRef.current = true;
      setCards(readPowerJson<FlashcardItem[]>(storageKey, []));
      setCursor(0);
      setFlipped(false);
    }
    void fetchPowerSuiteScopeResult<FlashcardItem[]>('flashcards', storageKey, []).then((result) => {
      if (!active) return;
      hydratedKeyRef.current = storageKey;
      if (!userMutatedRef.current && result.found && Array.isArray(result.data)) {
        skipNextSaveRef.current = true;
        setCards(result.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    if (hydratedKeyRef.current === storageKey && userMutatedRef.current) {
      void savePowerSuiteScope('flashcards', storageKey, cards);
    } else if (userMutatedRef.current) {
      writePowerJson(storageKey, cards);
    }
  }, [cards, storageKey]);

  const deck = useMemo(
    () => (dueOnly ? cards.filter((c) => isFlashcardDue(c)) : cards),
    [cards, dueOnly]
  );
  const activeCard = deck.length > 0 ? deck[cursor % deck.length] : null;
  const dueCount = useMemo(() => cards.filter((c) => isFlashcardDue(c)).length, [cards]);

  const handleImport = () => {
    const next = generateFlashcardsFromSources({
      existing: cards,
      mistakeCards,
      curriculumStatus,
    });
    const added = next.length - cards.length;
    userMutatedRef.current = true;
    setCards(next);
    setNotice(
      added > 0
        ? `${added} yeni kart yanlış kutusu ve müfredattan aktarıldı.`
        : 'Aktarılacak yeni kart bulunamadı.'
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const item: FlashcardItem = {
      id: `fc-${Date.now()}`,
      dersAdi: newSubject,
      front: newFront.trim(),
      back: newBack.trim(),
      source: 'custom',
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      dueAt: new Date().toISOString(),
    };
    userMutatedRef.current = true;
    setCards((prev) => [item, ...prev]);
    setNewFront('');
    setNewBack('');
    setShowAdd(false);
    setCursor(0);
    setFlipped(false);
  };

  const handleRate = (rating: FlashcardRating) => {
    if (!activeCard) return;
    const updated = rateFlashcardSM2(activeCard, rating);
    userMutatedRef.current = true;
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setFlipped(false);
    if (!dueOnly) {
      setCursor((prev) => prev + 1);
    }
    setNotice(
      rating === 'again'
        ? 'Kart 1 gün sonra tekrar sorulacak.'
        : `Kart ${updated.intervalDays} gün sonraya planlandı.`
    );
  };

  const handleDelete = (id: string) => {
    userMutatedRef.current = true;
    setCards((prev) => prev.filter((c) => c.id !== id));
    setFlipped(false);
    setCursor(0);
  };

  return (
    <section className="space-y-4">
      <div className="tc-glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              Sesli &amp; Flashcard Konu Kartları (Aktif Hatırlama)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Toplam {cards.length} kart · Bugün tekrar bekleyen:{' '}
              <strong className="font-semibold text-sky-700 dark:text-sky-300">{dueCount}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GlassActionButton
              type="button"
              variant={dueOnly ? 'primary' : 'secondary'}
              size="xs"
              onClick={() => {
                setDueOnly((v) => !v);
                setCursor(0);
                setFlipped(false);
              }}
            >
              {dueOnly ? 'Tüm Kartları Göster' : `Sadece Tekrar (${dueCount})`}
            </GlassActionButton>
            <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleImport}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Yanlışlardan Aktar
            </GlassActionButton>
            <GlassActionButton
              type="button"
              variant="emerald"
              size="xs"
              onClick={() => setShowAdd((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Yeni Kart
            </GlassActionButton>
          </div>
        </div>

        {notice && (
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/35 dark:text-sky-200">
            {notice}
          </div>
        )}

        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Ders
                <select
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                >
                  {SUBJECT_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                Ön Yüz (Soru / Kavram)
                <input
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder="Örn: Sinüs teoremi formülü nedir?"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Arka Yüz (Cevap / İpucu)
              <textarea
                rows={2}
                value={newBack}
                onChange={(e) => setNewBack(e.target.value)}
                placeholder="Örn: a/sinA = b/sinB = c/sinC = 2R"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
              />
            </label>
            <div className="flex justify-end gap-2">
              <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => setShowAdd(false)}>
                Vazgeç
              </GlassActionButton>
              <GlassActionButton type="submit" variant="primary" size="xs">
                Kartı Kaydet
              </GlassActionButton>
            </div>
          </form>
        )}

        {activeCard ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="w-full rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50 via-white to-slate-50 p-6 text-left transition hover:border-sky-400 dark:border-sky-500/30 dark:from-[#0b1724] dark:via-[#0d1118] dark:to-[#07090d]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <span>{activeCard.dersAdi} · {flipped ? 'ARKA YÜZ (CEVAP)' : 'ÖN YÜZ (SORU)'}</span>
                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                  {(cursor % deck.length) + 1} / {deck.length} · Aralık: {activeCard.intervalDays} gün
                </span>
              </div>
              <p className="mt-4 text-base font-semibold leading-relaxed text-slate-900 dark:text-white sm:text-lg">
                {flipped ? activeCard.back : activeCard.front}
              </p>
              <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
                {flipped ? 'Tekrar sıklığını seçerek SM-2 sırasını güncelle.' : 'Cevabı görmek için karta tıkla.'}
              </p>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => speakTurkish(flipped ? activeCard.back : activeCard.front)}
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Sesli Oku
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => handleDelete(activeCard.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Sil
                </GlassActionButton>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => handleRate('again')}>
                  Tekrar Et (1 gün)
                </GlassActionButton>
                <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => handleRate('hard')}>
                  Zorlandım
                </GlassActionButton>
                <GlassActionButton type="button" variant="emerald" size="xs" onClick={() => handleRate('good')}>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Hatırladım
                </GlassActionButton>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-center text-xs font-medium text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200">
            Tüm tekrar kartlarını tamamladın! Yeni kart ekleyebilir veya yanlış kutusundan aktarabilirsin.
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// #2: Sınav Günü & Optik Form Provası
// ============================================================

const CHOICES: OpticalChoice[] = ['A', 'B', 'C', 'D', 'E'];

export function OpticalExamPanel({
  userUid = 'guest',
  defaultExamType = 'TYT',
  onSaveToTrialExams,
  onSendWrongsToMistakes,
}: {
  userUid?: string;
  defaultExamType?: TrialExamType;
  onSaveToTrialExams?: (payload: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
    durationMin?: number;
    totalQuestions?: number;
  }) => void;
  onSendWrongsToMistakes?: (
    wrongs: Array<{
      questionNumber: number;
      dersAdi: string;
      studentAnswer: OpticalChoice;
      correctAnswer: OpticalChoice;
    }>,
    examType: TrialExamType
  ) => void;
}) {
  const historyKey = `timecoach_optical_history_v1_${userUid}`;
  const [examType, setExamType] = useState<TrialExamType>(defaultExamType);
  const sections = useMemo(() => buildOpticalSections(examType), [examType]);
  const [activeSectionId, setActiveSectionId] = useState<string>(() => sections[0]?.id ?? 'turkce');
  const [answers, setAnswers] = useState<Record<number, OpticalChoice>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [answerKeyText, setAnswerKeyText] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [history, setHistory] = useState<OpticalHistoryEntry[]>(() =>
    readPowerJson<OpticalHistoryEntry[]>(historyKey, [])
  );
  const [notice, setNotice] = useState<string | null>(null);
  const initialDefaultMin = defaultExamType === 'LGS' ? 75 : defaultExamType === 'AYT' ? 180 : 165;
  const [durationMin, setDurationMin] = useState<number>(initialDefaultMin);
  const [remainingSec, setRemainingSec] = useState<number>(initialDefaultMin * 60);
  const [running, setRunning] = useState(false);
  const [locked, setLocked] = useState(false);
  const hydratedHistoryRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedHistoryRef.current = null;
    setHistory(readPowerJson<OpticalHistoryEntry[]>(historyKey, []));
    void fetchPowerSuiteScopeResult<OpticalHistoryEntry[]>('optical_history', historyKey, []).then(
      (result) => {
        if (!active) return;
        hydratedHistoryRef.current = historyKey;
        if (result.found && Array.isArray(result.data)) {
          setHistory(result.data);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [historyKey]);

  useEffect(() => {
    if (hydratedHistoryRef.current === historyKey) {
      void savePowerSuiteScope('optical_history', historyKey, history);
    }
  }, [history, historyKey]);

  useEffect(() => {
    setActiveSectionId(sections[0]?.id ?? '');
    setAnswers({});
    setFlagged({});
    setLocked(false);
    setRunning(false);
    setNotice(null);
    const defaultMin = examType === 'LGS' ? 75 : examType === 'AYT' ? 180 : 165;
    setDurationMin(defaultMin);
    setRemainingSec(defaultMin * 60);
  }, [examType, sections]);

  useEffect(() => {
    if (!running || locked) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, locked]);

  useEffect(() => {
    if (running && remainingSec === 0) {
      setRunning(false);
      setLocked(true);
    }
  }, [running, remainingSec]);

  const parsedAnswerKey = useMemo(() => parseOpticalAnswerKey(answerKeyText), [answerKeyText]);
  const keyCount = Object.keys(parsedAnswerKey).length;
  const activeSection = sections.find((s) => s.id === activeSectionId) ?? sections[0];
  const summary = useMemo(
    () =>
      computeOpticalExamSummary({
        examType,
        sections,
        answers,
        flagged,
        answerKey: keyCount > 0 ? parsedAnswerKey : undefined,
      }),
    [examType, sections, answers, flagged, keyCount, parsedAnswerKey]
  );

  const wrongDetails = useMemo(
    () =>
      keyCount > 0
        ? buildOpticalWrongNumbers({ sections, answers, answerKey: parsedAnswerKey })
        : [],
    [keyCount, sections, answers, parsedAnswerKey]
  );

  const hh = Math.floor(remainingSec / 3600);
  const mm = Math.floor((remainingSec % 3600) / 60);
  const ss = remainingSec % 60;
  const formattedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;

  const toggleAnswer = (qNum: number, choice: OpticalChoice) => {
    if (locked) return;
    setAnswers((prev) => ({
      ...prev,
      [qNum]: prev[qNum] === choice ? null : choice,
    }));
  };

  const toggleFlag = (qNum: number) => {
    if (locked) return;
    setFlagged((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  };

  const saveSnapshotToHistory = () => {
    if (keyCount === 0) return;
    const entry: OpticalHistoryEntry = {
      id: `opt-${Date.now()}`,
      examType,
      date: getLocalDateKey(),
      totalQuestions: summary.totalQuestions,
      correctCount: summary.correctCount,
      wrongCount: summary.wrongCount,
      blankCount: summary.blankCount,
      netScore: summary.netScore,
      wrongNumbers: wrongDetails.map((w) => w.questionNumber),
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      writePowerJson(historyKey, next);
      return next;
    });
    setNotice(
      `Optik prova sonucu geçmişe kaydedildi: ${summary.correctCount}D / ${summary.wrongCount}Y / ${summary.netScore.toFixed(2)} Net.`
    );
  };

  const handleExportToTrialExams = () => {
    if (!onSaveToTrialExams || keyCount === 0) return;
    const rows = sections.map((sec) => {
      let dogru = 0;
      let yanlis = 0;
      let bos = 0;
      for (let i = 0; i < sec.questionCount; i += 1) {
        const qNum = sec.startNumber + i;
        const ans = answers[qNum] ?? null;
        const key = parsedAnswerKey[qNum] ?? null;
        if (!ans) {
          bos += 1;
        } else if (key && ans === key) {
          dogru += 1;
        } else if (key) {
          yanlis += 1;
        }
      }
      return { dersAdi: sec.dersAdi, dogru, yanlis, bos };
    });
    onSaveToTrialExams({
      sinavAdi: `${examType} Optik Prova (${getLocalDateKey()})`,
      sinavTipi: examType,
      tarih: getLocalDateKey(),
      rows,
      durationMin,
      totalQuestions: summary.totalQuestions,
    });
    setNotice('Optik prova sonuçları Deneme & Net analizine aktarıldı.');
  };

  const handleExportWrongsToMistakes = () => {
    if (!onSendWrongsToMistakes || wrongDetails.length === 0) return;
    onSendWrongsToMistakes(wrongDetails, examType);
    setNotice(`${wrongDetails.length} yanlış soru özeti Yanlış Kutusu'na aktarıldı.`);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Sınav Günü &amp; Optik Form Provası
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Sıralı ders geçişi, turlama bayrağı, canlı cevap anahtarı kontrolü ve tek tıkla deneme/yanlış aktarımı.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Optik sınav tipi"
            value={examType}
            onChange={(e) => setExamType(e.target.value as TrialExamType)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          >
            <option value="TYT">TYT (120 Soru)</option>
            <option value="AYT">AYT Sayısal (80 Soru)</option>
            <option value="LGS">LGS (90 Soru)</option>
          </select>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono-tabular text-xs font-bold text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/40 dark:text-sky-200">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            {formattedTime}
          </span>

          <GlassActionButton
            type="button"
            variant={showKeyInput ? 'primary' : 'secondary'}
            size="xs"
            onClick={() => setShowKeyInput((v) => !v)}
          >
            Cevap Anahtarı {keyCount > 0 ? `(${keyCount})` : ''}
          </GlassActionButton>

          <GlassActionButton
            type="button"
            variant={running ? 'secondary' : 'primary'}
            size="xs"
            disabled={locked}
            onClick={() => setRunning((v) => !v)}
          >
            <Play className="h-3 w-3" aria-hidden="true" />
            {running ? 'Duraklat' : 'Sınavı Başlat'}
          </GlassActionButton>

          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              setRunning(false);
              setLocked(true);
              if (keyCount > 0) saveSnapshotToHistory();
            }}
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            Kilitle &amp; Özetle
          </GlassActionButton>

          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              setAnswers({});
              setFlagged({});
              setLocked(false);
              setRunning(false);
              setNotice(null);
              setRemainingSec(durationMin * 60);
            }}
          >
            Sıfırla
          </GlassActionButton>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {showKeyInput && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 p-4 space-y-2.5 dark:border-sky-500/30 dark:bg-sky-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="optical-answer-key" className="text-xs font-bold text-slate-900 dark:text-white">
              Cevap Anahtarı Yapıştır (ör. <span className="font-mono-tabular">ABCDE ABCDE</span> veya <span className="font-mono-tabular">1-A 2-B 3-C</span>)
            </label>
            <span className="font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
              Okunan: {keyCount} / {summary.totalQuestions} soru
            </span>
          </div>
          <textarea
            id="optical-answer-key"
            rows={2}
            value={answerKeyText}
            onChange={(e) => setAnswerKeyText(e.target.value)}
            placeholder="ABCDEDCBA... veya 1.A 2.C 3.B ..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          {keyCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {onSaveToTrialExams && (
                <GlassActionButton type="button" variant="emerald" size="xs" onClick={handleExportToTrialExams}>
                  <Send className="h-3 w-3" aria-hidden="true" />
                  Deneme &amp; Net&apos;e Aktar
                </GlassActionButton>
              )}
              {onSendWrongsToMistakes && wrongDetails.length > 0 && (
                <GlassActionButton type="button" variant="primary" size="xs" onClick={handleExportWrongsToMistakes}>
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  Yanlışları Kutuya Aktar ({wrongDetails.length})
                </GlassActionButton>
              )}
              <GlassActionButton type="button" variant="secondary" size="xs" onClick={saveSnapshotToHistory}>
                <History className="h-3 w-3" aria-hidden="true" />
                Geçmişe Kaydet
              </GlassActionButton>
            </div>
          )}
        </div>
      )}

      <div className={`grid grid-cols-2 gap-2 text-xs ${keyCount > 0 ? 'sm:grid-cols-6' : 'sm:grid-cols-4'}`}>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">İşaretlenen</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">
            {summary.markedCount} / {summary.totalQuestions}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Boş Bırakılan</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
            {summary.blankCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Turlama İşaretli</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-300">
            {summary.flaggedCount}
          </p>
        </div>
        {keyCount > 0 ? (
          <>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/20">
              <p className="text-emerald-700 dark:text-emerald-300">Doğru</p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-300">
                {summary.correctCount}
              </p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 dark:border-red-500/30 dark:bg-red-950/20">
              <p className="text-red-700 dark:text-red-300">Yanlış</p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-red-700 dark:text-red-300">
                {summary.wrongCount}
              </p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-500/30 dark:bg-sky-950/20">
              <p className="text-sky-700 dark:text-sky-300">Tahmini Net</p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">
                {summary.netScore.toFixed(2)}
              </p>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
            <p className="text-slate-500 dark:text-slate-400">Durum</p>
            <p className="mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-300">
              {locked ? 'Kilitlendi (Özet)' : running ? 'Sınav Aktif' : 'Hazır'}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sınav bölümleri">
        {sections.map((sec) => {
          const stats = summary.bySubject.find((x) => x.dersAdi === sec.dersAdi);
          const active = sec.id === activeSection?.id;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSectionId(sec.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-sky-400 bg-sky-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-200'
              }`}
            >
              {sec.dersAdi} ({stats?.marked ?? 0}/{sec.questionCount})
            </button>
          );
        })}
      </div>

      {activeSection && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 max-h-[360px] overflow-y-auto pr-1">
          {Array.from({ length: activeSection.questionCount }, (_, i) => {
            const qNum = activeSection.startNumber + i;
            const current = answers[qNum] ?? null;
            const correctKey = parsedAnswerKey[qNum] ?? null;
            const isFlagged = Boolean(flagged[qNum]);
            const isWrong = Boolean(locked && current && correctKey && current !== correctKey);
            const isRight = Boolean(locked && current && correctKey && current === correctKey);
            return (
              <div
                key={qNum}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                  isWrong
                    ? 'border-red-300 bg-red-50/70 dark:border-red-500/45 dark:bg-red-950/25'
                    : isRight
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/45 dark:bg-emerald-950/25'
                    : isFlagged
                    ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/45 dark:bg-amber-950/25'
                    : 'border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#07090d]'
                }`}
              >
                <span className="font-mono-tabular w-7 font-bold text-slate-700 dark:text-slate-200">
                  {qNum}.
                </span>
                <div className="flex items-center gap-1">
                  {CHOICES.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={locked}
                      onClick={() => toggleAnswer(qNum, ch)}
                      className={`h-6 w-6 rounded-full border text-[11px] font-bold transition ${
                        current === ch
                          ? 'border-sky-500 bg-sky-600 text-white'
                          : locked && correctKey === ch
                          ? 'border-emerald-500 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                          : 'border-slate-300 text-slate-600 hover:border-sky-400 dark:border-[#2f3b52] dark:text-slate-300'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => toggleFlag(qNum)}
                  aria-label={`${qNum}. soruyu turlama için işaretle`}
                  className={`rounded p-1 ${
                    isFlagged ? 'text-amber-600 dark:text-amber-300' : 'text-slate-400 hover:text-amber-500'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <div className="border-t border-slate-200 pt-3 dark:border-[#1f2633] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              Son Optik Prova Geçmişi
            </span>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                writePowerJson(historyKey, []);
                void savePowerSuiteScope('optical_history', historyKey, []);
              }}
              className="text-[11px] text-slate-500 hover:text-red-600"
            >
              Geçmişi Temizle
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {history.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">{item.examType}</span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">{item.date}</span>
                </div>
                <p className="mt-1 font-mono-tabular text-[11px] text-slate-700 dark:text-slate-300">
                  {item.correctCount}D · {item.wrongCount}Y · {item.blankCount}B ·{' '}
                  <strong className="text-sky-700 dark:text-sky-300">{item.netScore.toFixed(2)} Net</strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================
// #2b: Soru Başı Hız / Tur (Lap) Kronometresi
// ============================================================

export function QuestionPaceTimerCard({ userUid = 'guest' }: { userUid?: string }) {
  const storageKey = `timecoach_pace_laps_v1_${userUid}`;
  const [laps, setLaps] = useState<PaceLapEntry[]>(() =>
    readPowerJson<PaceLapEntry[]>(storageKey, [])
  );
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lapStartSec, setLapStartSec] = useState(0);
  const hydratedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedRef.current = null;
    setLaps(readPowerJson<PaceLapEntry[]>(storageKey, []));
    void fetchPowerSuiteScopeResult<PaceLapEntry[]>('lap_history', storageKey, []).then((result) => {
      if (!active) return;
      hydratedRef.current = storageKey;
      if (result.found && Array.isArray(result.data)) {
        setLaps(result.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (hydratedRef.current === storageKey) {
      void savePowerSuiteScope('lap_history', storageKey, laps);
    }
  }, [laps, storageKey]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const stats = useMemo(() => computePaceStats(laps), [laps]);
  const currentLapSec = Math.max(0, elapsedSec - lapStartSec);
  const fmt = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const handleLap = () => {
    const duration = Math.max(1, currentLapSec);
    setLaps((prev) => {
      const entry: PaceLapEntry = {
        id: `lap-${Date.now()}`,
        label: `Soru ${prev.length + 1}`,
        seconds: duration,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...prev].slice(0, 60);
      writePowerJson(storageKey, next);
      return next;
    });
    setLapStartSec(elapsedSec);
  };

  const handleReset = () => {
    setRunning(false);
    setElapsedSec(0);
    setLapStartSec(0);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Timer className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Soru Başı Hız &amp; Tur Kronometresi
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Her soruda &ldquo;Tur Kaydet&rdquo; ile çözüm hızını ölç, ortalama süreyi ve en yavaş soruları gör.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono-tabular text-sm font-bold text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/40 dark:text-sky-200">
            {fmt(currentLapSec)}
          </span>
          <GlassActionButton
            type="button"
            variant={running ? 'secondary' : 'primary'}
            size="xs"
            onClick={() => setRunning((v) => !v)}
          >
            {running ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
            {running ? 'Duraklat' : 'Başlat'}
          </GlassActionButton>
          <GlassActionButton type="button" variant="emerald" size="xs" onClick={handleLap} disabled={!running && currentLapSec === 0}>
            <Flag className="h-3 w-3" aria-hidden="true" />
            Tur Kaydet
          </GlassActionButton>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleReset}>
            Sıfırla
          </GlassActionButton>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Toplam Soru</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">{stats.count}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Ortalama / Soru</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">{fmt(stats.avgSec)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">En Hızlı</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-300">{fmt(stats.fastestSec)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">En Yavaş</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-300">{fmt(stats.slowestSec)}</p>
        </div>
      </div>

      {laps.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {laps.slice(0, 12).map((lap) => (
              <span
                key={lap.id}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-200"
              >
                {lap.label}: {fmt(lap.seconds)}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setLaps([]);
              writePowerJson(storageKey, []);
              void savePowerSuiteScope('lap_history', storageKey, []);
            }}
            className="text-[11px] text-slate-500 hover:text-red-600"
          >
            Tur geçmişini temizle
          </button>
        </div>
      )}
    </section>
  );
}

// ============================================================
// #3: Konu Başına Kaynak / Kitap Takibi
// ============================================================

export function StudyBooksPanel({
  userUid,
  onAddBookStudyBlock,
}: {
  userUid: string;
  onAddBookStudyBlock?: (dersAdi: string, konuNotu: string, sureDk: number) => Promise<void>;
}) {
  const storageKey = `timecoach_books_v1_${userUid}`;
  const [books, setBooks] = useState<StudyBookResource[]>(() =>
    readPowerJson<StudyBookResource[]>(storageKey, [
      {
        id: 'book-1',
        dersAdi: 'Matematik',
        title: '3D TYT Matematik Soru Bankası',
        currentUnit: 'Fonksiyonlar',
        completedTests: 14,
        totalTests: 32,
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'book-2',
        dersAdi: 'Fizik',
        title: 'Bilgi Sarmal Fizik',
        currentUnit: 'Optik',
        completedTests: 9,
        totalTests: 24,
        updatedAt: new Date().toISOString(),
      },
    ])
  );
  const [showAdd, setShowAdd] = useState(false);
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [totalTests, setTotalTests] = useState(20);
  const [notice, setNotice] = useState<string | null>(null);

  const loadedKeyRef = useRef(storageKey);
  const hydratedKeyRef = useRef<string | null>(null);
  const skipNextSaveRef = useRef(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    hydratedKeyRef.current = null;
    userMutatedRef.current = false;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      skipNextSaveRef.current = true;
      setBooks(readPowerJson<StudyBookResource[]>(storageKey, []));
    }
    void fetchPowerSuiteScopeResult<StudyBookResource[]>('books', storageKey, []).then((result) => {
      if (!active) return;
      hydratedKeyRef.current = storageKey;
      if (!userMutatedRef.current && result.found && Array.isArray(result.data)) {
        skipNextSaveRef.current = true;
        setBooks(result.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    if (hydratedKeyRef.current === storageKey && userMutatedRef.current) {
      void savePowerSuiteScope('books', storageKey, books);
    } else if (userMutatedRef.current) {
      writePowerJson(storageKey, books);
    }
  }, [books, storageKey]);

  const handleAddBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    userMutatedRef.current = true;
    setBooks((prev) => [
      {
        id: `book-${Date.now()}`,
        dersAdi,
        title: title.trim(),
        currentUnit: unit.trim() || 'Genel',
        completedTests: 0,
        totalTests: Math.max(1, Number(totalTests) || 20),
        updatedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setTitle('');
    setUnit('');
    setShowAdd(false);
  };

  const adjustProgress = (id: string, delta: number) => {
    userMutatedRef.current = true;
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        const next = Math.max(0, Math.min(b.totalTests, b.completedTests + delta));
        return { ...b, completedTests: next, updatedAt: new Date().toISOString() };
      })
    );
  };

  const handlePlanFromBook = async (b: StudyBookResource) => {
    if (!onAddBookStudyBlock) return;
    await onAddBookStudyBlock(b.dersAdi, `${b.title} — ${b.currentUnit} (2 test)`, 40);
    setNotice(`"${b.title}" için +40 dk çalışma bloğu programına eklendi.`);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Kaynak &amp; Soru Bankası Takibi
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Kitap ilerlemeni takip et ve tek tıkla haftalık programa "2 test" çalışma bloğu olarak ekle.
          </p>
        </div>
        <GlassActionButton type="button" variant="primary" size="xs" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Kaynak Ekle
        </GlassActionButton>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddBook}
          className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:grid-cols-4 dark:border-[#1f2633] dark:bg-[#07090d]"
        >
          <select
            value={dersAdi}
            onChange={(e) => setDersAdi(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          >
            {SUBJECT_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Kaynak adı (ör. Orijinal AYT Mat)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="Aktif ünite (ör. Türev)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={200}
              value={totalTests}
              onChange={(e) => setTotalTests(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
            />
            <GlassActionButton type="submit" variant="emerald" size="xs">
              Ekle
            </GlassActionButton>
          </div>
        </form>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {books.map((book) => {
          const pct = calcBookProgressPct(book);
          return (
            <div
              key={book.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    {book.dersAdi} · {book.currentUnit}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{book.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBooks((prev) => prev.filter((x) => x.id !== book.id))}
                  aria-label="Kaynağı sil"
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/35"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
                  <span>{book.completedTests} / {book.totalTests} test</span>
                  <span>%{pct}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                  <div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => adjustProgress(book.id, -1)}>
                    −1
                  </GlassActionButton>
                  <GlassActionButton type="button" variant="emerald" size="xs" onClick={() => adjustProgress(book.id, 1)}>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    +1 Test
                  </GlassActionButton>
                </div>
                {onAddBookStudyBlock && (
                  <GlassActionButton
                    type="button"
                    variant="primary"
                    size="xs"
                    onClick={() => void handlePlanFromBook(book)}
                  >
                    <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                    Blok Ekle (40 dk)
                  </GlassActionButton>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// #4: Haftalık Ders İçi Not / Formül Kağıdı + Odak Mini Not Çekmecesi
// ============================================================

export function FormulaSheetPanel({
  userUid,
  studentName,
  mistakeCards,
}: {
  userUid: string;
  studentName: string;
  mistakeCards: MistakeCard[];
}) {
  const storageKey = `timecoach_notes_v1_${userUid}`;
  const [notes, setNotes] = useState<SubjectNoteSheet[]>(() =>
    readPowerJson<SubjectNoteSheet[]>(storageKey, [
      {
        id: 'note-1',
        dersAdi: 'Matematik',
        title: 'Türev Alma Kuralları Özeti',
        content: "(f·g)' = f'·g + f·g'\n(f/g)' = (f'·g - f·g') / g²\nZincir kuralı: (f(g(x)))' = f'(g(x)) · g'(x)",
        updatedAt: new Date().toISOString(),
      },
    ])
  );
  const [selectedSubject, setSelectedSubject] = useState('Matematik');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const loadedKeyRef = useRef(storageKey);
  const hydratedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedKeyRef.current = null;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      setNotes(readPowerJson<SubjectNoteSheet[]>(storageKey, []));
    }
    void fetchPowerSuiteScopeResult<SubjectNoteSheet[]>('notes', storageKey, []).then((result) => {
      if (!active) return;
      hydratedKeyRef.current = storageKey;
      if (result.found && Array.isArray(result.data)) {
        setNotes(result.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    if (hydratedKeyRef.current === storageKey) {
      void savePowerSuiteScope('notes', storageKey, notes);
    } else {
      writePowerJson(storageKey, notes);
    }
  }, [notes, storageKey]);

  const subjectNotes = notes.filter((n) => n.dersAdi === selectedSubject);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setNotes((prev) => [
      {
        id: `note-${Date.now()}`,
        dersAdi: selectedSubject,
        title: title.trim(),
        content: content.trim(),
        updatedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setTitle('');
    setContent('');
  };

  const handleDownloadPrintable = () => {
    const html = buildPrintableFormulaSheetHtml({
      studentName,
      dersAdi: selectedSubject,
      notes: subjectNotes,
      mistakeTips: mistakeCards.filter((m) => m.dersAdi === selectedSubject),
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedSubject.toLowerCase()}-formul-kagidi.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Haftalık Ders İçi Not &amp; Formül Kağıdı
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Ders başına kritik formüllerini topla ve tek sayfalık yazdırılabilir (PDF) özet olarak indir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          >
            {SUBJECT_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <GlassActionButton type="button" variant="primary" size="xs" onClick={handleDownloadPrintable}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Yazdırılabilir Kağıt İndir
          </GlassActionButton>
        </div>
      </div>

      <form onSubmit={handleAdd} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`${selectedSubject} başlık (ör. İntegral Alan Formülü)`}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Kısa formüller, hatırlatıcılar veya işlem adımları..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
        />
        <div className="flex justify-end">
          <GlassActionButton type="submit" variant="emerald" size="xs">
            Notu Kaydet
          </GlassActionButton>
        </div>
      </form>

      <div className="grid gap-3 sm:grid-cols-2">
        {subjectNotes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">
            {selectedSubject} dersi için henüz not eklenmedi.
          </p>
        ) : (
          subjectNotes.map((n) => (
            <div
              key={n.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">{n.title}</h3>
                <button
                  type="button"
                  onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                  className="text-slate-400 hover:text-red-500"
                  aria-label="Notu sil"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {n.content}
              </pre>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function FocusMiniNotesDrawer({
  isOpen,
  userUid,
  dersAdi,
  onClose,
}: {
  isOpen: boolean;
  userUid: string;
  dersAdi: string;
  onClose: () => void;
}) {
  const storageKey = `timecoach_notes_v1_${userUid}`;
  const [quickText, setQuickText] = useState('');
  const [notes, setNotes] = useState<SubjectNoteSheet[]>(() =>
    readPowerJson<SubjectNoteSheet[]>(storageKey, [])
  );

  useEffect(() => {
    if (isOpen) {
      setNotes(readPowerJson<SubjectNoteSheet[]>(storageKey, []));
    }
  }, [isOpen, storageKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subjectNotes = notes.filter(
    (n) => n.dersAdi.toLocaleLowerCase('tr-TR') === dersAdi.toLocaleLowerCase('tr-TR')
  );

  const handleSave = () => {
    if (!quickText.trim()) return;
    const next: SubjectNoteSheet[] = [
      {
        id: `note-${Date.now()}`,
        dersAdi,
        title: `Odak Notu (${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`,
        content: quickText.trim(),
        updatedAt: new Date().toISOString(),
      },
      ...notes,
    ];
    setNotes(next);
    void savePowerSuiteScope('notes', storageKey, next);
    setQuickText('');
  };

  return (
    <div
      role="dialog"
      aria-label="Hızlı Mini Not Çekmecesi"
      className="fixed bottom-4 right-4 z-50 w-full max-w-sm rounded-2xl border border-sky-300/60 bg-white/95 p-4 shadow-2xl backdrop-blur-md dark:border-sky-500/35 dark:bg-[#0d1118]/95 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <StickyNote className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Mini Not Çekmecesi · {dersAdi}
        </span>
        <GlassInteractiveButton onClick={onClose} aria-label="Not çekmecesini kapat" className="rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white">
          <X className="h-4 w-4" aria-hidden="true" />
        </GlassInteractiveButton>
      </div>

      <textarea
        rows={3}
        value={quickText}
        onChange={(e) => setQuickText(e.target.value)}
        placeholder="Odak sırasında aklına gelen formül veya soru notu..."
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
      />
      <div className="flex justify-end">
        <GlassActionButton type="button" variant="primary" size="xs" onClick={handleSave}>
          Hızlı Kaydet
        </GlassActionButton>
      </div>

      {subjectNotes.length > 0 && (
        <div className="max-h-36 overflow-y-auto space-y-1.5 border-t border-slate-200 pt-2 dark:border-[#1f2633]">
          {subjectNotes.slice(0, 4).map((n) => (
            <div key={n.id} className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] dark:bg-[#07090d]">
              <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{n.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
