// src/components/AcademicToolkitViews.tsx
// Öğrenci Akademik Araç Seti:
// 1. Deneme Sınavı & Net Takip Modülü (TYT / AYT / LGS)
// 2. Yanlış Soru Kutusu & 3-7-21 Gün Aralıklı Tekrar
// 3. YKS / LGS / Lise Müfredatı Konu İlerleme Haritası

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  FileUp,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  CurriculumTopicStatus,
  MistakeCard,
  MistakeReason,
  TrialExamRecord,
  TrialExamType,
} from '../types/timecoach';
import {
  CURRICULUM_CATALOG,
  MISTAKE_REASON_LABELS,
  calculateSubjectNet,
  computeCurriculumProgress,
  getMistakeStageLabel,
  isMistakeReviewDue,
  summarizeTrialExams,
  toYmdLocal,
} from '../utils/academicFeatures';

interface TrialExamsSectionProps {
  exams: TrialExamRecord[];
  onAddExam: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
  }) => void;
  onDeleteExam: (examId: string) => void;
  onBoostSubjectBlock: (dersAdi: string) => Promise<void>;
}

const DEFAULT_ROWS_BY_TYPE: Record<TrialExamType, string[]> = {
  TYT: ['Türkçe', 'Matematik', 'Fizik', 'Kimya'],
  AYT: ['Matematik', 'Fizik', 'Kimya', 'Biyoloji'],
  LGS: ['Türkçe', 'Matematik', 'Fen Bilimleri', 'İnkılap Tarihi'],
  'Okul Denemesi': ['Matematik', 'Türkçe'],
};

export function TrialExamsSection({
  exams,
  onAddExam,
  onDeleteExam,
  onBoostSubjectBlock,
}: TrialExamsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [sinavAdi, setSinavAdi] = useState('');
  const [sinavTipi, setSinavTipi] = useState<TrialExamType>('TYT');
  const [tarih, setTarih] = useState(() => toYmdLocal(new Date()));
  const [rows, setRows] = useState<
    Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>
  >(() =>
    DEFAULT_ROWS_BY_TYPE.TYT.map((dersAdi) => ({
      dersAdi,
      dogru: 15,
      yanlis: 3,
      bos: 2,
    }))
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);
  const [isBoosting, setIsBoosting] = useState(false);
  const examLockRef = useRef(false);
  const boostLockRef = useRef(false);

  const summary = useMemo(() => summarizeTrialExams(exams), [exams]);
  const sortedExams = useMemo(
    () =>
      [...exams].sort(
        (a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt)
      ),
    [exams]
  );

  const handleExamTypeChange = (nextType: TrialExamType) => {
    setSinavTipi(nextType);
    setRows(
      DEFAULT_ROWS_BY_TYPE[nextType].map((dersAdi) => ({
        dersAdi,
        dogru: 15,
        yanlis: 2,
        bos: 3,
      }))
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (examLockRef.current || isSubmittingExam) return;
    setFormError(null);
    if (sinavAdi.trim().length < 2) {
      setFormError('Lütfen deneme sınavı adını girin (örn. TYT Genel #3).');
      return;
    }
    const validRows = rows.filter((r) => r.dersAdi.trim().length > 0);
    if (validRows.length === 0) {
      setFormError('En az bir ders sonucu girmelisiniz.');
      return;
    }
    const invalidRow = validRows.find(
      (r) =>
        r.dogru < 0 ||
        r.dogru > 120 ||
        r.yanlis < 0 ||
        r.yanlis > 120 ||
        r.bos < 0 ||
        r.bos > 120 ||
        !Number.isFinite(r.dogru) ||
        !Number.isFinite(r.yanlis) ||
        !Number.isFinite(r.bos)
    );
    if (invalidRow) {
      setFormError(`${invalidRow.dersAdi} satırında Doğru, Yanlış ve Boş sayıları 0 ile 120 arasında olmalıdır.`);
      return;
    }

    examLockRef.current = true;
    setIsSubmittingExam(true);
    try {
      onAddExam({
        sinavAdi: sinavAdi.trim(),
        sinavTipi,
        tarih,
        rows: validRows,
      });
      setSinavAdi('');
      setShowForm(false);
    } finally {
      window.setTimeout(() => {
        examLockRef.current = false;
        setIsSubmittingExam(false);
      }, 150);
    }
  };

  const handleBoostSafe = async (subject: string) => {
    if (boostLockRef.current || isBoosting) return;
    boostLockRef.current = true;
    setIsBoosting(true);
    try {
      await onBoostSubjectBlock(subject);
    } finally {
      boostLockRef.current = false;
      setIsBoosting(false);
    }
  };

  const liveTotalNet = useMemo(
    () =>
      Math.round(
        rows.reduce(
          (acc, r) => acc + calculateSubjectNet(r.dogru, r.yanlis, sinavTipi),
          0
        ) * 100
      ) / 100,
    [rows, sinavTipi]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Deneme Sınavı & Net Takibi
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            TYT/AYT için 4 yanlış 1 net, LGS için 3 yanlış 1 net kuralıyla otomatik net hesaplanır.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 min-h-[40px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showForm ? 'Formu Kapat' : 'Deneme Sonucu Ekle'}
        </button>
      </div>

      {/* Özet Metrik Kartları */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-3">
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kayıtlı Deneme</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {summary.totalExams}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Son Toplam Net</p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className="font-mono-tabular text-2xl font-semibold text-sky-800 dark:text-sky-300">
              {summary.latestTotalNet}
            </p>
            {summary.netDelta !== null && (
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  summary.netDelta >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {summary.netDelta >= 0 ? `+${summary.netDelta}` : summary.netDelta} önceki denemeye göre
              </span>
            )}
          </div>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Güçlendirilmesi Önerilen Ders
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {summary.weakestSubject ?? 'Henüz yok'}
            </p>
            {summary.weakestSubject && (
              <button
                type="button"
                disabled={isBoosting}
                onClick={() => void handleBoostSafe(summary.weakestSubject!)}
                className="min-h-[40px] rounded-lg border border-sky-700 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#0a1929] dark:text-sky-300 disabled:opacity-60"
              >
                +50 dk Tekrar Ekle
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Yeni Deneme Formu */}
      {showForm && (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="exam-name"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Deneme Adı
                </label>
                <input
                  id="exam-name"
                  type="text"
                  value={sinavAdi}
                  onChange={(e) => setSinavAdi(e.target.value)}
                  placeholder="Örn: TYT Genel Deneme #3"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="exam-type"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Sınav Türü
                </label>
                <select
                  id="exam-type"
                  value={sinavTipi}
                  onChange={(e) => handleExamTypeChange(e.target.value as TrialExamType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="TYT">TYT (4Y = 1D)</option>
                  <option value="AYT">AYT (4Y = 1D)</option>
                  <option value="LGS">LGS (3Y = 1D)</option>
                  <option value="Okul Denemesi">Okul Denemesi</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="exam-date"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Tarih
                </label>
                <input
                  id="exam-date"
                  type="date"
                  value={tarih}
                  onChange={(e) => setTarih(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ders Bazlı Doğru / Yanlış / Boş
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRows((prev) => [
                      ...prev,
                      { dersAdi: '', dogru: 0, yanlis: 0, bos: 0 },
                    ])
                  }
                  className="min-h-[40px] px-2 text-xs font-semibold text-sky-800 hover:underline dark:text-sky-300"
                >
                  + Ders Satırı Ekle
                </button>
              </div>

              {rows.map((row, idx) => {
                const net = calculateSubjectNet(row.dogru, row.yanlis, sinavTipi);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-12 md:items-end dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Ders Adı
                      </label>
                      <input
                        type="text"
                        value={row.dersAdi}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dersAdi: e.target.value } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Doğru
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.dogru}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dogru: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Yanlış
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.yanlis}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, yanlis: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Boş
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={row.bos}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, bos: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-sky-800 dark:text-sky-300">
                        {net} Net
                      </span>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`${row.dersAdi || 'Ders'} satırını kaldır`}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-[#252d3d] dark:text-slate-300"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-300" role="alert">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hesaplanan Toplam Net: {liveTotalNet}
              </span>
              <button
                type="submit"
                disabled={isSubmittingExam}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 min-h-[40px] disabled:opacity-60"
              >
                {isSubmittingExam && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isSubmittingExam ? 'Kaydediliyor...' : 'Denemeyi Kaydet'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Net Gelişim Listesi */}
      {sortedExams.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[#1f2633] dark:bg-[#11161f]">
          <TrendingUp className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Henüz kayıtlı deneme sınavı yok. Yukarıdaki düğmeden ilk deneme netlerini girebilirsin.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedExams.map((exam) => (
            <article
              key={exam.id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#11161f]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-400">
                    {exam.sinavTipi} · {exam.tarih}
                  </span>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {exam.sinavAdi}
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {exam.toplamNet} Net
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExam(exam.id)}
                    aria-label={`${exam.sinavAdi} sınavını sil`}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-500 hover:text-red-700 dark:border-[#252d3d] dark:text-slate-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {exam.dersSonuclari.map((s) => (
                  <div
                    key={s.dersAdi}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
                      <span>{s.dersAdi}</span>
                      <span className="font-mono-tabular text-sky-800 dark:text-sky-300">
                        {s.net} Net
                      </span>
                    </div>
                    <p className="mt-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                      {s.dogru}D · {s.yanlis}Y · {s.bos}B
                    </p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

interface MistakeBoxSectionProps {
  cards: MistakeCard[];
  onAddCard: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    notMetni: string;
    gorselUrl?: string | null;
  }) => void;
  onAdvanceStage: (cardId: string) => void;
  onDeleteCard: (cardId: string) => void;
  onScheduleReview: (cardId: string) => Promise<void>;
}

export function MistakeBoxSection({
  cards,
  onAddCard,
  onAdvanceStage,
  onDeleteCard,
  onScheduleReview,
}: MistakeBoxSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [konu, setKonu] = useState('');
  const [hataNedeni, setHataNedeni] = useState<MistakeReason>('dikkat_hatasi');
  const [notMetni, setNotMetni] = useState('');
  const [gorselUrl, setGorselUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingCard, setIsSubmittingCard] = useState(false);
  const [schedulingCardId, setSchedulingCardId] = useState<string | null>(null);
  const cardLockRef = useRef(false);
  const scheduleLockRef = useRef(false);

  const dueCount = useMemo(
    () => cards.filter((c) => isMistakeReviewDue(c)).length,
    [cards]
  );
  const masteredCount = useMemo(
    () => cards.filter((c) => c.stage >= 3).length,
    [cards]
  );

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setFormError('Soru görseli en fazla 1.2 MB olabilir.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setGorselUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (cardLockRef.current || isSubmittingCard) return;
    setFormError(null);
    if (!konu.trim() || !notMetni.trim()) {
      setFormError('Konu adı ve kısa çözüm notu gereklidir.');
      return;
    }
    cardLockRef.current = true;
    setIsSubmittingCard(true);
    try {
      onAddCard({
        dersAdi,
        konu,
        hataNedeni,
        notMetni,
        gorselUrl,
      });
      setKonu('');
      setNotMetni('');
      setGorselUrl(null);
      setShowForm(false);
    } finally {
      window.setTimeout(() => {
        cardLockRef.current = false;
        setIsSubmittingCard(false);
      }, 150);
    }
  };

  const handleScheduleSafe = async (cardId: string) => {
    if (scheduleLockRef.current || schedulingCardId !== null) return;
    scheduleLockRef.current = true;
    setSchedulingCardId(cardId);
    try {
      await onScheduleReview(cardId);
    } finally {
      scheduleLockRef.current = false;
      setSchedulingCardId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Yanlış Soru Kutusu & 3–7–21 Gün Aralıklı Tekrar
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Yapamadığın soruları hata türüyle sakla; 3., 7. ve 21. günlerde tek tıkla programına 25 dk tekrar bloğu ekle.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 min-h-[40px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showForm ? 'Formu Kapat' : 'Yanlış Soru Ekle'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-3">
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bugün Tekrarı Gelen
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-amber-700 dark:text-amber-400">
            {dueCount}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Toplam Soru Kartı
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {cards.length}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pekiştirilen Konular
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {masteredCount}
          </p>
        </div>
      </div>

      {showForm && (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#11161f]"
        >
          <div className="h-[2px] w-full bg-amber-500" aria-hidden="true" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="mistake-subject"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Ders
                </label>
                <select
                  id="mistake-subject"
                  value={dersAdi}
                  onChange={(e) => setDersAdi(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="Matematik">Matematik</option>
                  <option value="Fizik">Fizik</option>
                  <option value="Kimya">Kimya</option>
                  <option value="Biyoloji">Biyoloji</option>
                  <option value="Türkçe">Türkçe</option>
                  <option value="Tarih">Tarih</option>
                  <option value="Coğrafya">Coğrafya</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="mistake-topic"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Konu Başlığı
                </label>
                <input
                  id="mistake-topic"
                  type="text"
                  value={konu}
                  onChange={(e) => setKonu(e.target.value)}
                  placeholder="Örn: İnce Kenarlı Mercek"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="mistake-reason"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Hata Nedeni
                </label>
                <select
                  id="mistake-reason"
                  value={hataNedeni}
                  onChange={(e) => setHataNedeni(e.target.value as MistakeReason)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  {Object.entries(MISTAKE_REASON_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="mistake-note"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Doğru Çözüm / Kendine Not
              </label>
              <textarea
                id="mistake-note"
                rows={2}
                value={notMetni}
                onChange={(e) => setNotMetni(e.target.value)}
                placeholder="Neyi gözden kaçırdığını ve bir dahaki sefere neye dikkat edeceğini kısaca yaz..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200">
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                {gorselUrl ? 'Görsel Eklendi' : 'Soru Fotoğrafı Ekle (Opsiyonel)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  className="sr-only"
                />
              </label>
              <button
                type="submit"
                disabled={isSubmittingCard}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 min-h-[40px] disabled:opacity-60"
              >
                {isSubmittingCard && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isSubmittingCard ? 'Kaydediliyor...' : 'Yanlış Kutusuna Kaydet'}
              </button>
            </div>
            {formError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-300" role="alert">
                {formError}
              </p>
            )}
          </div>
        </form>
      )}

      {cards.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[#1f2633] dark:bg-[#11161f]">
          <RotateCcw className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Yanlış Soru Kutun şu an boş. Denemelerde kaçırdığın soruları ekleyerek kalıcı öğrenme döngüsü başlatabilirsin.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cards.map((card) => {
            const due = isMistakeReviewDue(card);
            return (
              <article
                key={card.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#11161f]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-sky-800 dark:text-sky-400">{card.dersAdi}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {MISTAKE_REASON_LABELS[card.hataNedeni]}
                      </span>
                      {due && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          Tekrarı Geldi
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
                      {card.konu}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCard(card.id)}
                    aria-label={`${card.konu} kartını sil`}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-500 hover:text-red-700 dark:border-[#252d3d] dark:text-slate-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {card.notMetni}
                </p>

                {card.gorselUrl && (
                  <img
                    src={card.gorselUrl}
                    alt={`${card.dersAdi} soru notu`}
                    className="max-h-40 w-full rounded-lg border border-slate-200 object-contain dark:border-[#1f2633]"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-[#1f2633]">
                  <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                    {getMistakeStageLabel(card.stage)} ·{' '}
                    {card.stage < 3 ? `Hedef: ${card.nextReviewDate}` : 'Tamamlandı'}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    {card.stage < 3 && (
                      <>
                        <button
                          type="button"
                          disabled={schedulingCardId === card.id}
                          onClick={() => void handleScheduleSafe(card.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 disabled:opacity-60"
                        >
                          {schedulingCardId === card.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Programa Ekle (25 dk)
                        </button>
                        <button
                          type="button"
                          onClick={() => onAdvanceStage(card.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Tekrarı Tamamla
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CurriculumProgressSectionProps {
  statusMap: Record<string, CurriculumTopicStatus>;
  onUpdateStatus: (topicId: string, status: CurriculumTopicStatus) => void;
  onAddTopicBlock: (dersAdi: string, konu: string) => Promise<void>;
}

export function CurriculumProgressSection({
  statusMap,
  onUpdateStatus,
  onAddTopicBlock,
}: CurriculumProgressSectionProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('Tümü');

  const subjects = useMemo(
    () => ['Tümü', ...Array.from(new Set(CURRICULUM_CATALOG.map((t) => t.dersAdi)))],
    []
  );
  const progress = useMemo(
    () => computeCurriculumProgress(CURRICULUM_CATALOG, statusMap),
    [statusMap]
  );

  const visibleTopics = useMemo(
    () =>
      subjectFilter === 'Tümü'
        ? CURRICULUM_CATALOG
        : CURRICULUM_CATALOG.filter((t) => t.dersAdi === subjectFilter),
    [subjectFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            YKS / AYT / LGS Müfredat Konu İlerleme Haritası
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Konuları ilerleme durumuna göre işaretle ve eksik konular için doğrudan programa odak bloğu ekle.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="curriculum-filter" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Ders:
          </label>
          <select
            id="curriculum-filter"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
          >
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* İlerleme Özeti */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#11161f]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
            <Layers className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Genel Müfredat Tamamlanma
          </span>
          <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
            {progress.completedCount} / {progress.totalTopics} konu (%{progress.completionPct}) ·{' '}
            {progress.reviewNeededCount} tekrar gerekli
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
          <div
            className="h-full rounded-full bg-sky-600 transition-all"
            style={{ width: `${progress.completionPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {visibleTopics.map((topic) => {
          const st = statusMap[topic.id] ?? 'baslanmadi';
          return (
            <div
              key={topic.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1f2633] dark:bg-[#11161f]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-sky-800 dark:text-sky-400">
                    {topic.dersAdi} · {topic.sinavGrubu}
                  </span>
                </div>
                <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {topic.konu}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label={`${topic.konu} durum seçimi`}
                  value={st}
                  onChange={(e) =>
                    onUpdateStatus(topic.id, e.target.value as CurriculumTopicStatus)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <option value="baslanmadi">Başlanmadı</option>
                  <option value="calisiliyor">Çalışılıyor</option>
                  <option value="tekrar_gerekli">Tekrar Gerekli</option>
                  <option value="tamamlandi">Tamamlandı</option>
                </select>

                <button
                  type="button"
                  onClick={() => void onAddTopicBlock(topic.dersAdi, topic.konu)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Programa Ekle
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
