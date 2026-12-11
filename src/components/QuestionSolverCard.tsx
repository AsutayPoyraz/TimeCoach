// src/components/QuestionSolverCard.tsx
// Madde 1: Fotoğraf / PDF / Metin ile Anında Soru Çözümü ve 1 Tıkla Yanlış Kutusuna Aktarım (3-7-21 Gün).

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Send,
  Settings,
  X,
} from 'lucide-react';
import type { ApiConnectionInfo, MistakeReason } from '../types/timecoach';
import { MISTAKE_REASON_LABELS } from '../utils/academicFeatures';

interface QuestionSolverCardProps {
  defaultSubject?: string;
  activeAiConnection?: ApiConnectionInfo | null;
  lastModelUsed?: string | null;
  onAskQuestion?: (params: {
    question: string;
    subject: string;
    mediaMimeType?: string;
    mediaBase64?: string;
  }) => Promise<string>;
  onAddMistakeCard?: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    notMetni: string;
    gorselUrl?: string | null;
  }) => unknown;
  onOpenSettings?: () => void;
}

const SUBJECT_CHOICES = [
  'Matematik',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Türkçe',
  'Edebiyat',
  'Tarih',
  'Coğrafya',
  'Fen Bilimleri',
  'Yabancı Dil',
];

export function QuestionSolverCard({
  defaultSubject = 'Matematik',
  activeAiConnection,
  lastModelUsed,
  onAskQuestion,
  onAddMistakeCard,
  onOpenSettings,
}: QuestionSolverCardProps) {
  const [subject, setSubject] = useState(defaultSubject || 'Matematik');
  const [topic, setTopic] = useState('');
  const [question, setQuestion] = useState('');
  const [mediaFileName, setMediaFileName] = useState<string | null>(null);
  const [mediaMimeType, setMediaMimeType] = useState<string | undefined>(undefined);
  const [mediaBase64, setMediaBase64] = useState<string | undefined>(undefined);
  const [mediaDataUrl, setMediaDataUrl] = useState<string | null>(null);

  const [isSolving, setIsSolving] = useState(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [hataNedeni, setHataNedeni] = useState<MistakeReason>('bilgi_eksigi');
  const [savedToMistakeBox, setSavedToMistakeBox] = useState(false);

  useEffect(() => {
    if (defaultSubject) {
      setSubject(defaultSubject);
    }
  }, [defaultSubject]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSolveError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setSolveError('Yalnızca JPEG, PNG, WebP veya PDF dosyası yükleyebilirsiniz.');
      e.target.value = '';
      return;
    }
    if (file.size > 2_500_000) {
      setSolveError('Dosya boyutu en fazla 2.5 MB olabilir.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      setMediaMimeType(file.type);
      setMediaBase64(b64);
      setMediaFileName(file.name);
      setMediaDataUrl(file.type.startsWith('image/') ? dataUrl : null);
      setSavedToMistakeBox(false);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearMedia = () => {
    setMediaFileName(null);
    setMediaMimeType(undefined);
    setMediaBase64(undefined);
    setMediaDataUrl(null);
  };

  const handleSolveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSolveError(null);
    if (!onAskQuestion) return;
    if (!question.trim() && !mediaBase64) {
      setSolveError('Çözüm için soruyu yazın veya fotoğraf/PDF yükleyin.');
      return;
    }
    if (!activeAiConnection) {
      setSolveError('AI ile soru çözmek için Profilim bölümünden bir AI sağlayıcı bağlayın.');
      return;
    }

    setIsSolving(true);
    setSavedToMistakeBox(false);
    try {
      const promptText =
        question.trim() ||
        `Yüklenen ${mediaFileName || 'soru'} dosyasını adım adım çöz ve temel formülü/püf noktasını özetle.`;
      const reply = await onAskQuestion({
        subject: subject.trim() || 'Genel',
        question: promptText,
        mediaMimeType,
        mediaBase64,
      });
      setAnswer(reply);
    } catch (err) {
      setSolveError(err instanceof Error ? err.message : 'Soru yanıtlanamadı.');
    } finally {
      setIsSolving(false);
    }
  };

  const handleSaveToMistakeBox = () => {
    if (!onAddMistakeCard) return;
    const cleanTopic =
      topic.trim() ||
      (question.trim() ? question.trim().slice(0, 60) : `${subject} Soru Notu`);
    const summaryText = answer
      ? `Soru: ${question.trim() || mediaFileName || cleanTopic}\n\nÇözüm Özeti: ${answer.slice(0, 420)}`
      : question.trim() || `${mediaFileName || cleanTopic} tekrar notu`;
    onAddMistakeCard({
      dersAdi: subject.trim() || 'Matematik',
      konu: cleanTopic,
      hataNedeni,
      notMetni: summaryText,
      gorselUrl: mediaDataUrl,
    });
    setSavedToMistakeBox(true);
  };

  const hasContentForCard = Boolean(answer || question.trim() || mediaDataUrl);

  return (
    <section
      aria-label="Fotoğraf ve PDF Soru Çözücü"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Fotoğraf / PDF Soru Çözücü &amp; Yanlış Kutusuna Aktar
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Takıldığın sorunun fotoğrafını, PDF dosyasını veya metnini yükle; çözüm adımını al ve tek tıkla 3-7-21 tekrar kutuna ekle.
          </p>
        </div>

        {activeAiConnection ? (
          <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-300">
            Model: {lastModelUsed || activeAiConnection.seciliModel}
          </span>
        ) : (
          onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-800 dark:hover:bg-sky-900"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              AI Sağlayıcı Bağla
            </button>
          )
        )}
      </div>

      <form noValidate onSubmit={handleSolveSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="solver-subject"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Ders
            </label>
            <select
              id="solver-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              {!SUBJECT_CHOICES.includes(subject) && (
                <option value={subject}>{subject}</option>
              )}
              {SUBJECT_CHOICES.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="solver-topic"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Konu Başlığı (Yanlış Kutusu için)
            </label>
            <input
              id="solver-topic"
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setSavedToMistakeBox(false);
              }}
              placeholder="Örn: İnce Kenarlı Mercek / Türev Ekstremum"
              className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="solver-question-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Soru Metni veya Takıldığın Adım
          </label>
          <textarea
            id="solver-question-input"
            rows={2}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setSavedToMistakeBox(false);
            }}
            placeholder="Soruyu yazabilir veya aşağıdan fotoğraf / PDF yükleyebilirsin..."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
          />
        </div>

        {mediaFileName && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-[#1f2633] dark:bg-[#11161f]">
            <div className="flex items-center gap-2.5 min-w-0">
              {mediaDataUrl ? (
                <img
                  src={mediaDataUrl}
                  alt="Yüklenen soru önizlemesi"
                  className="h-12 w-12 shrink-0 rounded border border-slate-200 object-cover dark:border-[#252d3d]"
                />
              ) : (
                <FileText className="h-5 w-5 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              )}
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                {mediaFileName}
              </span>
            </div>
            <button
              type="button"
              onClick={clearMedia}
              aria-label="Yüklenen dosyayı kaldır"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:text-red-700 dark:border-[#252d3d] dark:text-slate-300"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {solveError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
          >
            {solveError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
            <Camera className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Fotoğraf / PDF Seç
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          <button
            type="submit"
            disabled={isSolving || !onAskQuestion || !activeAiConnection}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-50"
          >
            {isSolving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isSolving ? 'Çözüm Üretiliyor...' : 'AI ile Soruyu Çöz'}
          </button>
        </div>
      </form>

      {answer && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 dark:border-sky-500/30 dark:bg-sky-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-900 dark:text-sky-300">
              Adım Adım Çözüm Önerisi
            </span>
            {lastModelUsed && (
              <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400">
                {lastModelUsed}
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap dark:text-slate-200">
            {answer}
          </p>
        </div>
      )}

      {onAddMistakeCard && hasContentForCard && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-[#1f2633]">
          <div className="flex items-center gap-2">
            <label
              htmlFor="solver-mistake-reason"
              className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
            >
              Hata Nedeni:
            </label>
            <select
              id="solver-mistake-reason"
              value={hataNedeni}
              onChange={(e) => {
                setHataNedeni(e.target.value as MistakeReason);
                setSavedToMistakeBox(false);
              }}
              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              {Object.entries(MISTAKE_REASON_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={savedToMistakeBox}
            onClick={handleSaveToMistakeBox}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-65"
          >
            {savedToMistakeBox ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {savedToMistakeBox
              ? 'Yanlış Kutusuna Eklendi'
              : 'Yanlış Kutusuna Ekle (3-7-21 Gün)'}
          </button>
        </div>
      )}
    </section>
  );
}
