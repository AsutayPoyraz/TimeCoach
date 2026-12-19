// src/components/StudentWowTools.tsx
// Öğrenci yüksek etki özellikleri:
// 1) Feynman Sesli Anlatım Testi ("Öğret ki Öğren" Modu)
// 2) Sıralama Kaldıraç Haritası ("Hangi +1 Net Sıralamanı Daha Çok Fırlar?")
// 3) Gerçek Salon "Stres Bağışıklığı" Provası (Web Audio salon sesi + süreli baskı tatbikatı)
// 4) "Geçmiş Kendinle Yarış" Hayalet Tempo Takibi

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  Ghost,
  Headphones,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach';
import { formatMmSs } from '../utils/featurePack11';
import {
  computeGhostSelfPace,
  computeRankingLeverageMap,
  computeStressImmunityScore,
  evaluateFeynmanExplanation,
  extractExpectedConceptsForPrompt,
  type FeynmanEvaluationResult,
  type StressDrillResult,
  type YksTrack,
} from '../utils/featurePackWow';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

// ===========================================================================
// 1) Feynman Sesli Anlatım Testi ("Öğret ki Öğren" Modu)
// ===========================================================================

interface FeynmanAttemptRecord {
  id: string;
  dersAdi: string;
  konu: string;
  score: number;
  verdict: FeynmanEvaluationResult['verdict'];
  createdAt: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEFAULT_FEYNMAN_TOPICS = [
  {
    id: 'default-turev',
    dersAdi: 'Matematik',
    konu: 'Türev & Ekstremum Noktaları',
    notMetni: 'İşaret tablosu ve eğimin sıfır olması',
  },
  {
    id: 'default-optik',
    dersAdi: 'Fizik',
    konu: 'İnce Kenarlı Mercek ve Odak',
    notMetni: 'Asal eksen, kırılma ve gerçek/sanal görüntü',
  },
  {
    id: 'default-paragraf',
    dersAdi: 'Türkçe',
    konu: 'Paragrafta Ana Düşünce & Çıkarım',
    notMetni: 'Bağlam ve yazarın kanıtı',
  },
  {
    id: 'default-gaz',
    dersAdi: 'Kimya',
    konu: 'İdeal Gazlar & Basınç-Hacim',
    notMetni: 'Mol, Kelvin sıcaklık ilişkisi',
  },
];

export function FeynmanVoiceRecallCard({
  userUid,
  mistakeCards,
  onAddStudyBlock,
}: {
  userUid: string;
  mistakeCards: MistakeCard[];
  onAddStudyBlock?: (dersAdi: string, konu: string) => Promise<void>;
}) {
  const storageKey = `timecoach_feynman_history_v1_${userUid}`;

  const topicOptions = useMemo(() => {
    const fromMistakes = mistakeCards.slice(0, 6).map((c) => ({
      id: `m-${c.id}`,
      dersAdi: c.dersAdi,
      konu: c.konu,
      notMetni: c.notMetni,
    }));
    return fromMistakes.length > 0 ? fromMistakes : DEFAULT_FEYNMAN_TOPICS;
  }, [mistakeCards]);

  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => topicOptions[0]?.id ?? 'default-turev');
  const activeTopic = useMemo(
    () => topicOptions.find((t) => t.id === selectedTopicId) ?? topicOptions[0] ?? DEFAULT_FEYNMAN_TOPICS[0],
    [selectedTopicId, topicOptions]
  );

  const conceptPrompt = useMemo(
    () =>
      extractExpectedConceptsForPrompt({
        dersAdi: activeTopic.dersAdi,
        konu: activeTopic.konu,
        notMetni: activeTopic.notMetni,
      }),
    [activeTopic]
  );

  const [explanationText, setExplanationText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [timerRunning, setTimerRunning] = useState(false);
  const [evaluation, setEvaluation] = useState<FeynmanEvaluationResult | null>(null);
  const [addedBlockFeedback, setAddedBlockFeedback] = useState<string | null>(null);
  const [history, setHistory] = useState<FeynmanAttemptRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as FeynmanAttemptRecord[]) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          try {
            recognitionRef.current?.stop();
          } catch {
            // yoksay
          }
          setIsListening(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // yoksay
      }
    };
  }, []);

  const handleSelectTopic = (nextId: string) => {
    setSelectedTopicId(nextId);
    setEvaluation(null);
    setAddedBlockFeedback(null);
    setSecondsLeft(45);
    setTimerRunning(false);
  };

  const toggleVoiceRecording = () => {
    setSpeechNotice(null);
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // yoksay
      }
      setIsListening(false);
      setTimerRunning(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setSpeechNotice(
        'Tarayıcın canlı ses tanımayı desteklemiyor; aşağıdaki kutuya sesli düşünür gibi yazıp analiz edebilirsin.'
      );
      setTimerRunning(true);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'tr-TR';
      recognition.continuous = true;
      recognition.interimResults = true;
      const basePrefix = explanationText.trim() ? `${explanationText.trim()} ` : '';
      recognition.onresult = (event) => {
        if (!event.results) return;
        const chunks: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const transcript = event.results[i]?.[0]?.transcript;
          if (transcript) chunks.push(transcript);
        }
        setExplanationText(`${basePrefix}${chunks.join(' ')}`.trim());
      };
      recognition.onerror = () => {
        setIsListening(false);
        setTimerRunning(false);
        setSpeechNotice(
          'Mikrofon erişimi alınamadı veya ses durakladı; metin kutusunu düzenleyip Analiz Et diyebilirsin.'
        );
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
      setSecondsLeft(45);
      setTimerRunning(true);
    } catch {
      setSpeechNotice('Ses kaydı başlatılamadı; metin girişiyle devam edebilirsin.');
    }
  };

  const handleEvaluate = () => {
    setTimerRunning(false);
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // yoksay
    }
    const result = evaluateFeynmanExplanation({
      explanationText,
      expectedKeywords: conceptPrompt.keywords,
    });
    setEvaluation(result);
    const rec: FeynmanAttemptRecord = {
      id: `fey-${Date.now()}`,
      dersAdi: activeTopic.dersAdi,
      konu: activeTopic.konu,
      score: result.score,
      verdict: result.verdict,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [rec, ...history].slice(0, 5);
    setHistory(nextHistory);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextHistory));
    } catch {
      // yoksay
    }
  };

  return (
    <section
      data-testid="feynman-voice-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
              <Mic className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Feynman Sesli Anlatım Testi (&ldquo;Öğret ki Öğren&rdquo;)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                45 saniyede konuyu arkadaşına anlatır gibi sesle veya yazıyla açıkla — ezber mi gerçek kavrama mı ölçelim.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200">
          <span>Süre:</span>
          <span className="font-mono text-sm">{formatMmSs(secondsLeft)}</span>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Anlatacağın Konu ({mistakeCards.length > 0 ? 'Yanlış Kutundan' : 'Temel Seçki'})
          </label>
          <select
            value={activeTopic.id}
            onChange={(e) => handleSelectTopic(e.target.value)}
            aria-label="Feynman anlatım konusu"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {topicOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.dersAdi} · {item.konu}
              </option>
            ))}
          </select>
        </div>

        <GlassActionButton
          type="button"
          onClick={toggleVoiceRecording}
          className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${
            isListening
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'bg-violet-600 text-white hover:bg-violet-700'
          }`}
        >
          {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {isListening ? 'Dinlemeyi Durdur' : 'Mikrofonla Anlat (45 sn)'}
        </GlassActionButton>
      </div>

      <div className="mt-3 rounded-2xl border border-violet-200/70 bg-violet-50/70 p-3.5 text-xs text-violet-900 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200">
        <span className="font-bold">Rehber Soru:</span> {conceptPrompt.guidingQuestion}
      </div>

      {speechNotice && (
        <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">{speechNotice}</p>
      )}

      <div className="mt-3">
        <textarea
          rows={3}
          value={explanationText}
          onChange={(e) => setExplanationText(e.target.value)}
          placeholder='Örn: "Bir noktada yerel maksimum oluşur çünkü türev o noktada sıfır olur ve işareti artıdan eksiye değişir..."'
          className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-sm text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
        />
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            İpucu: &ldquo;çünkü / bu yüzden&rdquo; ile nedenini açıklamak kavrama puanını artırır.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setExplanationText('');
                setEvaluation(null);
                setSecondsLeft(45);
                setTimerRunning(false);
              }}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Temizle
            </button>
            <GlassActionButton
              type="button"
              onClick={handleEvaluate}
              disabled={!explanationText.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-45 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Anlatımı Analiz Et
            </GlassActionButton>
          </div>
        </div>
      </div>

      {evaluation && (
        <div
          data-testid="feynman-evaluation-result"
          className={`mt-4 rounded-2xl border p-4 ${
            evaluation.verdict === 'gercek_kavrama'
              ? 'border-emerald-300 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/30'
              : evaluation.verdict === 'yuzeysel'
                ? 'border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30'
                : 'border-rose-300 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{evaluation.headline}</p>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{evaluation.feedback}</p>
            </div>
            <div className="rounded-2xl bg-white/90 px-3.5 py-2 text-center shadow-xs dark:bg-slate-900/90">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Kavrama Puanı
              </div>
              <div className="text-xl font-extrabold text-violet-700 dark:text-violet-300">
                {evaluation.score}/100
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span
              className={`rounded-lg px-2 py-0.5 font-semibold ${
                evaluation.hasCausalReasoning
                  ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-600/15 text-rose-800 dark:text-rose-300'
              }`}
            >
              {evaluation.hasCausalReasoning ? 'Neden-Sonuç Bağlı (+20)' : 'Neden-Sonuç Eksik'}
            </span>
            {evaluation.coveredKeywords.map((kw) => (
              <span
                key={`cov-${kw}`}
                className="rounded-lg bg-emerald-600/15 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-300"
              >
                ✓ {kw}
              </span>
            ))}
            {evaluation.missingKeywords.slice(0, 4).map((kw) => (
              <span
                key={`miss-${kw}`}
                className="rounded-lg bg-slate-200/80 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                Eksik: {kw}
              </span>
            ))}
          </div>

          {evaluation.verdict !== 'gercek_kavrama' && onAddStudyBlock && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-slate-700/60">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Eksik kalan kavramları 25 dk odak bloğuyla kapatabilirsin.
              </span>
              <button
                type="button"
                onClick={async () => {
                  await onAddStudyBlock(activeTopic.dersAdi, `${activeTopic.konu} · Feynman Tekrarı`);
                  setAddedBlockFeedback('Programa 25 dk Feynman pekiştirme bloğu eklendi!');
                }}
                className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
              >
                + Pekiştirme Bloğu Ekle
              </button>
            </div>
          )}
          {addedBlockFeedback && (
            <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {addedBlockFeedback}
            </p>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
          <span className="font-semibold text-slate-500 dark:text-slate-400">Son Denemeler:</span>
          {history.map((item) => (
            <span
              key={item.id}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {item.dersAdi}: <strong>{item.score}</strong>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 2) Sıralama Kaldıraç Haritası ("Hangi +1 Net Sıralamanı Daha Çok Fırlar?")
// ===========================================================================

function inferDefaultTrack(targetExam: string): YksTrack {
  const upper = targetExam.toLocaleUpperCase('tr-TR');
  if (upper.includes('LGS')) return 'lgs';
  if (upper.includes('EA') || upper.includes('EŞİT')) return 'esit_agirlik';
  if (upper.includes('SÖZ')) return 'sozel';
  return 'sayisal';
}

export function RankingLeverageMapCard({
  targetExam,
  exams,
  mistakeCards,
  onAddBoostBlock,
}: {
  targetExam: string;
  exams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
  onAddBoostBlock: (dersAdi: string, konuNotu: string) => Promise<void>;
}) {
  const [track, setTrack] = useState<YksTrack>(() => inferDefaultTrack(targetExam));
  const [boostNotice, setBoostNotice] = useState<string | null>(null);
  const [busySubject, setBusySubject] = useState<string | null>(null);

  const leverage = useMemo(
    () =>
      computeRankingLeverageMap({
        track,
        exams,
        mistakeCards,
      }),
    [track, exams, mistakeCards]
  );

  const maxJump = Math.max(1, ...leverage.items.map((item) => item.estimatedRankJumpPer3Net));

  return (
    <section
      data-testid="ranking-leverage-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Sıralama Kaldıraç Haritası (+1 Net Etkisi)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aynı çalışma saatiyle hangi derste +3 net yaparsan sıralaman kaç kat daha hızlı sıçrar?
            </p>
          </div>
        </div>

        <GlassSegmentedControl
          ariaLabel="Sıralama kaldıracı puan türü"
          value={track}
          onChange={(val) => setTrack(val as YksTrack)}
          options={[
            { id: 'sayisal', label: 'Sayısal' },
            { id: 'esit_agirlik', label: 'EA' },
            { id: 'sozel', label: 'Sözel' },
            { id: 'lgs', label: 'LGS' },
          ]}
        />
      </div>

      <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs font-medium text-sky-950 dark:border-sky-800/60 dark:bg-sky-950/35 dark:text-sky-200">
        <span className="font-bold">Stratejik Fırsat:</span> {leverage.topRecommendation}
      </div>

      {boostNotice && (
        <p className="mt-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {boostNotice}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {leverage.items.map((item, idx) => {
          const widthPct = Math.max(18, Math.round((item.estimatedRankJumpPer3Net / maxJump) * 100));
          return (
            <div
              key={`${item.examLabel}-${item.dersAdi}`}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-extrabold ${
                      idx === 0
                        ? 'bg-amber-400/25 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.dersAdi}
                  </span>
                  <span className="rounded-lg bg-sky-600/15 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                    {item.relativeLeverageRatio}x Kaldıraç
                  </span>
                  {item.currentNet !== null && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Son Net: {item.currentNet}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    +3 Net ≈ +{item.estimatedRankJumpPer3Net.toLocaleString('tr-TR')} sıra
                  </span>
                  <button
                    type="button"
                    disabled={busySubject === item.dersAdi}
                    onClick={async () => {
                      setBusySubject(item.dersAdi);
                      try {
                        const topicNote =
                          item.mistakeTopics.length > 0
                            ? `${item.mistakeTopics[0]} · Yüksek Kaldıraç Bloğu`
                            : 'Yüksek Sıralama Kaldıracı Çalışması';
                        await onAddBoostBlock(item.dersAdi, topicNote);
                        setBoostNotice(`${item.dersAdi} için 45 dk kaldıraç bloğu haftalık programa eklendi.`);
                      } finally {
                        setBusySubject(null);
                      }
                    }}
                    className="rounded-xl bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    +45 dk Blok
                  </button>
                </div>
              </div>

              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full transition-all ${
                    idx === 0
                      ? 'bg-gradient-to-r from-sky-500 to-emerald-500'
                      : 'bg-sky-500/75 dark:bg-sky-400/75'
                  }`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span>{item.actionTip}</span>
                {item.mistakeTopics.length > 0 && (
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    Açık Konular: {item.mistakeTopics.join(', ')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ===========================================================================
// 3) Gerçek Salon "Stres Bağışıklığı" Provası
// ===========================================================================

interface DrillQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

const STRESS_DRILL_QUESTIONS: DrillQuestion[] = [
  {
    id: 'sd1',
    prompt: 'Hızlandırılmış Soru 1/4: 3x - 7 = 14 denkleminde x² + 1 değeri kaçtır?',
    options: ['48', '50', '37', '65'],
    correctIndex: 1,
  },
  {
    id: 'sd2',
    prompt: 'Hızlandırılmış Soru 2/4: Bir araç 90 km/s sabit hızla 40 dakikada kaç km yol alır?',
    options: ['45 km', '54 km', '60 km', '72 km'],
    correctIndex: 2,
  },
  {
    id: 'sd3',
    prompt: 'Hızlandırılmış Soru 3/4: "Yazar eleştirisinde yapıcı olmayı seçmiş" cümlesinde ton hangisidir?',
    options: ['Karamsar', 'Destekleyici ve dengeli', 'Alaycı', 'Kayıtsız'],
    correctIndex: 1,
  },
  {
    id: 'sd4',
    prompt: 'Hızlandırılmış Soru 4/4: Yüzde 25 indirimli fiyatı 150 TL olan kitabın indirimsiz fiyatı kaç TL’dir?',
    options: ['180 TL', '187.5 TL', '200 TL', '225 TL'],
    correctIndex: 2,
  },
];

export function ExamHallStressImmunityCard() {
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [proctorVoiceEnabled, setProctorVoiceEnabled] = useState(false);
  const [drillActive, setDrillActive] = useState(false);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [result, setResult] = useState<StressDrillResult | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const stopAmbientAudio = () => {
    try {
      noiseSourceRef.current?.stop();
    } catch {
      // yoksay
    }
    noiseSourceRef.current = null;
    try {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    } catch {
      // yoksay
    }
    audioCtxRef.current = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // yoksay
    }
  };

  const playClockTick = (ctx: AudioContext) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.035, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.07);
    } catch {
      // yoksay
    }
  };

  const startAmbientSoundscape = () => {
    if (!ambientEnabled) return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor();
      audioCtxRef.current = ctx;

      // Hafif salon uğultusu + kağıt hışırtısı için filtrelenmiş düşük sesli pembe/beyaz gürültü
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      noiseSourceRef.current = source;
      playClockTick(ctx);
    } catch {
      // Tarayıcı ses politikası engellerse sessiz devam et
    }

    if (proctorVoiceEnabled) {
      try {
        if ('speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(
            'Dikkat, son 10 dakika. Kodlamalarınızı kontrol ediniz.'
          );
          utter.lang = 'tr-TR';
          utter.rate = 0.98;
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // yoksay
      }
    }
  };

  useEffect(() => {
    if (!drillActive) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (ambientEnabled && audioCtxRef.current && next % 5 === 0) {
          playClockTick(audioCtxRef.current);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [drillActive, ambientEnabled]);

  useEffect(() => {
    return () => {
      stopAmbientAudio();
    };
  }, []);

  const handleStartDrill = () => {
    setResult(null);
    setQuestionIdx(0);
    setCorrectCount(0);
    setElapsedSec(0);
    setDrillActive(true);
    startAmbientSoundscape();
  };

  const handleStopDrill = () => {
    setDrillActive(false);
    stopAmbientAudio();
  };

  const handleAnswer = (optionIdx: number) => {
    const current = STRESS_DRILL_QUESTIONS[questionIdx];
    const nextCorrect = correctCount + (optionIdx === current.correctIndex ? 1 : 0);
    setCorrectCount(nextCorrect);

    if (questionIdx + 1 >= STRESS_DRILL_QUESTIONS.length) {
      setDrillActive(false);
      stopAmbientAudio();
      setResult(
        computeStressImmunityScore({
          correctCount: nextCorrect,
          totalQuestions: STRESS_DRILL_QUESTIONS.length,
          durationSec: Math.max(4, elapsedSec),
          ambientStressEnabled: ambientEnabled,
        })
      );
      return;
    }
    setQuestionIdx((prev) => prev + 1);
  };

  const currentQ = STRESS_DRILL_QUESTIONS[questionIdx];

  return (
    <section
      data-testid="stress-immunity-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Headphones className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Gerçek Salon &ldquo;Stres Bağışıklığı&rdquo; Provası
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Salon uğultusu, saat tik-tağı ve gözetmen uyarısı altında 4 hızlı soru çözerek sınav anı paniğini sıfırla.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAmbientEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              ambientEnabled
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {ambientEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Salon Sesleri: {ambientEnabled ? 'Açık' : 'Sessiz'}
          </button>
          <button
            type="button"
            onClick={() => setProctorVoiceEnabled((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              proctorVoiceEnabled
                ? 'border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Gözetmen Anonsu: {proctorVoiceEnabled ? 'Açık' : 'Kapalı'}
          </button>
        </div>
      </div>

      {!drillActive ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">
              Hazır olduğunda provayı başlat (4 hızlı odak sorusu)
            </p>
            <p className="mt-0.5">
              Ortam baskısı altında doğruluğu ve temponu ölçerek Soğukkanlılık Skoru üretir.
            </p>
          </div>
          <GlassActionButton
            type="button"
            onClick={handleStartDrill}
            className="inline-flex items-center gap-2 rounded-2xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-700"
          >
            <Play className="h-4 w-4" />
            Salon Provasını Başlat
          </GlassActionButton>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/25">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
            <span>
              Soru {questionIdx + 1} / {STRESS_DRILL_QUESTIONS.length} · Geçen Süre:{' '}
              <span className="font-mono">{formatMmSs(elapsedSec)}</span>
            </span>
            <button
              type="button"
              onClick={handleStopDrill}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              <Square className="h-3 w-3" />
              Durdur
            </button>
          </div>

          <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{currentQ.prompt}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {currentQ.options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleAnswer(idx)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:border-amber-500 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-amber-500"
              >
                {String.fromCharCode(65 + idx)}) {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {result && (
        <div
          data-testid="stress-immunity-result"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/80 p-4 dark:border-emerald-800 dark:bg-emerald-950/30"
        >
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <ShieldAlert className="h-4 w-4" />
              <span>{result.badge}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
              {result.correctCount}/{result.answeredCount} doğru · Toplam {result.durationSec} saniye
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Soğukkanlılık</div>
              <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                {result.calmScore}/100
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartDrill}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Tekrar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 4) "Geçmiş Kendinle Yarış" Hayalet Tempo Takibi
// ===========================================================================

export function GhostSelfPaceCard({
  blocks,
  sessions,
  exams,
  onStartQuickFocus,
}: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams: TrialExamRecord[];
  onStartQuickFocus: (block: StudyBlock) => void;
}) {
  const snapshot = useMemo(
    () =>
      computeGhostSelfPace({
        blocks,
        sessions,
        exams,
      }),
    [blocks, sessions, exams]
  );

  const maxMin = Math.max(60, snapshot.currentWeekMinutes, snapshot.ghostWeekMinutes);
  const currentPct = Math.min(100, Math.round((snapshot.currentWeekMinutes / maxMin) * 100));
  const ghostPct = Math.min(100, Math.round((snapshot.ghostWeekMinutes / maxMin) * 100));

  const nextLaunchableBlock = useMemo<StudyBlock>(() => {
    const pending = blocks.find(
      (b) => b.durum === 'bekliyor' || b.durum === 'atlandi'
    );
    if (pending) return pending;
    return blocks[0] ?? {
      blockId: Date.now(),
      userId: 0,
      dersAdi: 'Matematik',
      konuNotu: 'Hayalet Tempo 25 Dk Odak Sprinti',
      baslangicZamani: new Date().toISOString(),
      sureDk: 25,
      molaDk: 5,
      durum: 'bekliyor',
      kaynak: 'manuel',
    };
  }, [blocks]);

  return (
    <section
      data-testid="ghost-self-pace-card"
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Ghost className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Geçmiş Kendinle Yarış (Hayalet Tempo)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Başkalarıyla değil, 1 hafta önceki kendi performans hayaletinle yarışıyorsun.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold ${
            snapshot.status === 'onde'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : snapshot.status === 'geride'
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
          }`}
        >
          {snapshot.status === 'onde' ? (
            <Flame className="h-3.5 w-3.5" />
          ) : (
            <Award className="h-3.5 w-3.5" />
          )}
          {snapshot.minuteDiff >= 0 ? `+${snapshot.minuteDiff} dk Fark` : `${snapshot.minuteDiff} dk Fark`}
        </span>
      </div>

      <p className="mt-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/70 p-3 text-xs font-medium text-indigo-950 dark:border-indigo-800/50 dark:bg-indigo-950/30 dark:text-indigo-200">
        {snapshot.summaryText}
      </p>

      <div className="mt-4 space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-800 dark:text-slate-100">Bu Haftaki Sen</span>
            <span className="text-indigo-700 dark:text-indigo-300">
              {snapshot.currentWeekMinutes} dk · {snapshot.currentCompletedBlocks} blok
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-all"
              style={{ width: `${Math.max(8, currentPct)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-500 dark:text-slate-400">Geçmiş Hayaletin (Önceki 7 Gün)</span>
            <span className="text-slate-600 dark:text-slate-400">
              {snapshot.ghostWeekMinutes} dk · {snapshot.ghostCompletedBlocks} blok
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-slate-400/80 transition-all dark:bg-slate-600"
              style={{ width: `${Math.max(8, ghostPct)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          {snapshot.latestNet !== null && (
            <span className="inline-flex items-center gap-1 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Son Net: {snapshot.latestNet}
              {snapshot.netDiff !== null && (
                <span className={snapshot.netDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                  ({snapshot.netDiff >= 0 ? `+${snapshot.netDiff}` : snapshot.netDiff})
                </span>
              )}
            </span>
          )}
        </div>

        <GlassActionButton
          type="button"
          onClick={() => onStartQuickFocus(nextLaunchableBlock)}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <Play className="h-3.5 w-3.5" />
          Odakla Hayaleti Geç
        </GlassActionButton>
      </div>
    </section>
  );
}
