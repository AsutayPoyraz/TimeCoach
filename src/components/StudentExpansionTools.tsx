// src/components/StudentExpansionTools.tsx
// Öğrenci için 7 yeni modüler araç:
// #1 ObpPlacementCalculatorCard: OBP & Yerleştirme Puanı Hesaplayıcı
// #2 SchoolGradesTrackerCard: Okul Yazılı Notu & Dönem Ortalaması (Karne Takibi)
// #3 ExamResultCardScannerCard: Deneme Sonuç Fişi / Karne Metni Ayrıştırıcı & Aktarma
// #4 ReadingSpeedTrainerCard: Paragraf & Okuma Hızı (WPM) Antrenörü
// #5 ConceptMapCanvasCard: İnteraktif Kavram Haritası Tuvali
// #6 StudyBuddyCard: Birebir Çalışma Arkadaşı (İkili Taahhüt)
// #12 MistakeLeakTrendCard: Ders Bazlı "Soru Kaçak Trendi" Analizi

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Calculator,
  FileScan,
  Gauge,
  Handshake,
  Link2,
  Loader2,
  Network,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  Upload,
} from 'lucide-react';
import type {
  MistakeCard,
  MistakeReason,
  TrialExamRecord,
  TrialExamType,
} from '../types/timecoach';
import { callExamResultScannerAi } from '../lib/v2Service';
import { toYmdLocal } from '../utils/academicFeatures';
import { readFileAsDataUrlWithRetry } from '../utils/fileReaderRetry';
import {
  type BuddyCommitmentState,
  type ConceptMapDocument,
  type ReadingHistoryEntry,
  type SchoolGradeEntry,
  READING_PASSAGES,
  buildMistakeTrendSeries,
  calculateObpPlacementScore,
  computeBuddyProgress,
  computeReadingSpeedStats,
  computeSchoolGradesSummary,
  countWordsTr,
  normalizeConceptMap,
  parseExamResultCardText,
} from '../utils/expansionSuite12';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import { fetchPowerSuiteScopeResult, savePowerSuiteScope } from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

const SCHOOL_SUBJECTS = [
  'Türkçe',
  'Edebiyat',
  'Matematik',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Tarih',
  'Coğrafya',
  'İngilizce',
];

const REASON_LABELS: Record<MistakeReason, { label: string; color: string }> = {
  bilgi_eksigi: { label: 'Bilgi Eksiği', color: 'bg-sky-500' },
  dikkat_hatasi: { label: 'Dikkat Hatası', color: 'bg-amber-500' },
  zaman_yonetimi: { label: 'Zaman Yönetimi', color: 'bg-rose-500' },
  yorum_hatasi: { label: 'Yorum Hatası', color: 'bg-violet-500' },
};

// ===========================================================================
// #1 OBP & Yerleştirme Puanı Hesaplayıcı
// ===========================================================================

export function ObpPlacementCalculatorCard({
  userUid,
  targetExam,
  exams,
}: {
  userUid: string;
  targetExam: string;
  exams: TrialExamRecord[];
}) {
  const defaultType: 'TYT' | 'AYT' | 'LGS' = targetExam.toUpperCase().includes('LGS')
    ? 'LGS'
    : targetExam.toUpperCase().includes('AYT') && !targetExam.toUpperCase().includes('TYT')
      ? 'AYT'
      : 'TYT';
  const latestFull = exams.find((e) => !e.isBranchExam) ?? exams[0] ?? null;

  const [examType, setExamType] = useState<'TYT' | 'AYT' | 'LGS'>(defaultType);
  const [currentNet, setCurrentNet] = useState<number>(() =>
    latestFull ? Math.round(latestFull.toplamNet) : defaultType === 'LGS' ? 60 : 70
  );
  const [diplomaScore, setDiplomaScore] = useState<number>(() => {
    const saved = readPowerJson<SchoolGradeEntry[]>(`timecoach_school_grades_v1_${userUid}`, []);
    const summary = computeSchoolGradesSummary(saved);
    return summary.overallAverage ?? 86;
  });
  const [targetScore, setTargetScore] = useState<number>(examType === 'LGS' ? 450 : 440);
  const [brokenObp, setBrokenObp] = useState(false);

  const result = useMemo(
    () =>
      calculateObpPlacementScore({
        examType,
        currentNet,
        diplomaScore,
        targetScore,
        brokenObp,
      }),
    [brokenObp, currentNet, diplomaScore, examType, targetScore]
  );

  return (
    <section
      aria-label="OBP ve yerleştirme puanı hesaplayıcı"
      data-testid="obp-placement-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            OBP &amp; Yerleştirme Puanı Simülatörü
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Ham deneme puanı, diploma notu katkısı ve hedef puana kalan tahmini net farkı.
          </p>
        </div>
        <select
          aria-label="Sınav türü"
          value={examType}
          onChange={(e) => setExamType(e.target.value as 'TYT' | 'AYT' | 'LGS')}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="TYT">TYT</option>
          <option value="AYT">AYT</option>
          <option value="LGS">LGS</option>
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">Mevcut Net</span>
          <input
            type="number"
            min={0}
            max={120}
            step={0.25}
            value={currentNet}
            onChange={(e) => setCurrentNet(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        {examType !== 'LGS' && (
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">Diploma / OBP (50–100)</span>
            <input
              type="number"
              min={50}
              max={100}
              step={0.5}
              value={diplomaScore}
              onChange={(e) => setDiplomaScore(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
            />
          </label>
        )}
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">Hedef Puan</span>
          <input
            type="number"
            min={100}
            max={560}
            value={targetScore}
            onChange={(e) => setTargetScore(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
      </div>

      {examType !== 'LGS' && (
        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={brokenObp}
            onChange={(e) => setBrokenObp(e.target.checked)}
            className="accent-sky-600"
          />
          Kırık OBP uygula (geçen yıl yerleşildiyse katkı yarılanır)
        </label>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-tabular">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Ham Puan</p>
          <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{result.rawScore}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-500/30 dark:bg-[#0f2233]">
          <p className="text-[11px] text-sky-800 dark:text-sky-300">OBP Katkısı</p>
          <p className="mt-0.5 text-lg font-bold text-sky-900 dark:text-sky-200">+{result.obpPoints}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/30">
          <p className="text-[11px] text-emerald-800 dark:text-emerald-300">Yerleştirme</p>
          <p className="mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">
            {result.placementScore}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-500/30 dark:bg-amber-950/30">
          <p className="text-[11px] text-amber-800 dark:text-amber-300">Kalan Net (Tah.)</p>
          <p className="mt-0.5 text-lg font-bold text-amber-900 dark:text-amber-200">
            +{result.estimatedExtraNetsNeeded}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] font-mono-tabular">
        {result.netPerSubjectImpact.map((imp) => (
          <span
            key={imp.dersAdi}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-slate-300"
          >
            {imp.dersAdi}: +1 net ≈ +{imp.gainPerNet} puan
          </span>
        ))}
      </div>
    </section>
  );
}

// ===========================================================================
// #2 Okul Yazılı Notu & Dönem Ortalaması (Karne Takibi)
// ===========================================================================

export function SchoolGradesTrackerCard({ userUid }: { userUid: string }) {
  const storageKey = `timecoach_school_grades_v1_${userUid}`;
  const [entries, setEntries] = useState<SchoolGradeEntry[]>(() =>
    readPowerJson<SchoolGradeEntry[]>(storageKey, [])
  );
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [w1, setW1] = useState('');
  const [w2, setW2] = useState('');
  const [oral, setOral] = useState('');
  const [project, setProject] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setEntries(readPowerJson<SchoolGradeEntry[]>(storageKey, []));
    void fetchPowerSuiteScopeResult<SchoolGradeEntry[]>('school_grades', storageKey, []).then((result) => {
      if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
      writePowerJson(storageKey, result.data);
      setEntries(result.data);
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: SchoolGradeEntry[]) => {
    userMutatedRef.current = true;
    setEntries(next);
    void savePowerSuiteScope('school_grades', storageKey, next);
  };

  const summary = useMemo(() => computeSchoolGradesSummary(entries), [entries]);

  const parseOpt = (val: string): number | null => {
    if (!val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const row: SchoolGradeEntry = {
      id: `sg-${Date.now()}`,
      dersAdi,
      written1: parseOpt(w1),
      written2: parseOpt(w2),
      oral: parseOpt(oral),
      project: parseOpt(project),
      updatedAt: new Date().toISOString(),
    };
    const next = [row, ...entries.filter((x) => x.dersAdi !== dersAdi)];
    persist(next);
    setW1('');
    setW2('');
    setOral('');
    setProject('');
  };

  return (
    <section
      aria-label="Okul yazılı notları ve dönem ortalaması"
      data-testid="school-grades-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Okul Yazılı Notları &amp; Dönem Ortalaması
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Yazılı, sözlü ve proje notlarını kaydet; dönem ortalaman ve tahmini OBP katkın otomatik hesaplansın.
          </p>
        </div>
        {summary.overallAverage !== null && (
          <div className="flex flex-wrap gap-2 font-mono-tabular text-xs">
            <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-bold text-sky-900 dark:border-sky-500/35 dark:bg-[#0f2233] dark:text-sky-200">
              Genel Ort: {summary.overallAverage}
            </span>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
              OBP Katkı: +{summary.estimatedObpContribution}
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="grid gap-2 sm:grid-cols-6 items-end">
        <select
          aria-label="Ders seç"
          value={dersAdi}
          onChange={(e) => setDersAdi(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {SCHOOL_SUBJECTS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          type="number"
          min={0}
          max={100}
          placeholder="1. Yazılı"
          value={w1}
          onChange={(e) => setW1(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="number"
          min={0}
          max={100}
          placeholder="2. Yazılı"
          value={w2}
          onChange={(e) => setW2(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="number"
          min={0}
          max={100}
          placeholder="Sözlü"
          value={oral}
          onChange={(e) => setOral(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="number"
          min={0}
          max={100}
          placeholder="Proje"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton type="submit" variant="primary" size="xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Not Kaydet
        </GlassActionButton>
      </form>

      {summary.rows.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Henüz yazılı notu girilmedi. Ders seçip notlarını ekleyerek karne ortalamanı takip edebilirsin.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-[#1f2633] dark:text-slate-400">
                <th className="py-2 pr-2 font-semibold">Ders</th>
                <th className="py-2 px-2 font-semibold">1. Yazılı</th>
                <th className="py-2 px-2 font-semibold">2. Yazılı</th>
                <th className="py-2 px-2 font-semibold">Sözlü</th>
                <th className="py-2 px-2 font-semibold">Proje</th>
                <th className="py-2 px-2 font-semibold">Ortalama</th>
                <th className="py-2 pl-2 text-right font-semibold">İşlem</th>
              </tr>
            </thead>
            <tbody className="font-mono-tabular divide-y divide-slate-100 dark:divide-[#1a212e]">
              {summary.rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-2 font-sans font-semibold text-slate-900 dark:text-white">
                    {r.dersAdi}
                  </td>
                  <td className="py-2 px-2">{r.written1 ?? '—'}</td>
                  <td className="py-2 px-2">{r.written2 ?? '—'}</td>
                  <td className="py-2 px-2">{r.oral ?? '—'}</td>
                  <td className="py-2 px-2">{r.project ?? '—'}</td>
                  <td className="py-2 px-2 font-bold text-sky-700 dark:text-sky-300">
                    {r.average ?? '—'}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <button
                      type="button"
                      aria-label={`${r.dersAdi} notunu sil`}
                      onClick={() => persist(entries.filter((x) => x.id !== r.id))}
                      className="rounded p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #3 Deneme Sonuç Fişi / Karne Metni Ayrıştırıcı
// ===========================================================================

export function ExamResultCardScannerCard({
  defaultExamType = 'TYT',
  onImportToExams,
}: {
  defaultExamType?: TrialExamType;
  onImportToExams: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
  }) => void;
}) {
  const [rawText, setRawText] = useState('');
  const [sinavAdi, setSinavAdi] = useState('');
  const [sinavTipi, setSinavTipi] = useState<TrialExamType>(defaultExamType);
  const [notice, setNotice] = useState<string | null>(null);
  const [isScanningMedia, setIsScanningMedia] = useState(false);

  const parsed = useMemo(() => parseExamResultCardText(rawText), [rawText]);

  const handleFileLoad = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4_000_000) {
      setNotice('Dosya boyutu en fazla 4 MB olabilir.');
      return;
    }
    if (file.type.startsWith('text/') || file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
      try {
        const content = await file.text();
        setRawText(content.slice(0, 12_000));
        setNotice(`"${file.name}" dosyasından metin yüklendi; önizlemeyi kontrol edip aktarabilirsin.`);
      } catch {
        setNotice('Dosya okunamadı. Lütfen metni doğrudan yapıştırarak dene.');
      }
      return;
    }

    setIsScanningMedia(true);
    setNotice(`"${file.name}" karne belgesi taranıyor...`);
    readFileAsDataUrlWithRetry(file, {
      onSuccess: async (dataUrl) => {
        try {
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          const scanned = await callExamResultScannerAi({
            rawText,
            imageBase64: b64 || undefined,
            mimeType: file.type || 'image/png',
            fileName: file.name,
            defaultExamType: sinavTipi,
          });
          setSinavAdi(scanned.sinavAdi);
          setSinavTipi(scanned.sinavTipi);
          setRawText(
            scanned.rows
              .map((r) => `${r.dersAdi} D: ${r.dogru} Y: ${r.yanlis} B: ${r.bos}`)
              .join('\n')
          );
          setNotice(
            scanned.source === 'ai'
              ? `"${file.name}" AI ile okundu (${scanned.rows.length} ders). Satırları kontrol edip "Denemelere Aktar"a bas.`
              : scanned.warning ||
                  `${scanned.rows.length} taslak ders satırı yüklendi; değerleri düzenleyip aktarabilirsin.`
          );
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Karne görseli analiz edilemedi.');
        } finally {
          setIsScanningMedia(false);
        }
      },
      onFailure: (failure) => {
        setIsScanningMedia(false);
        setNotice(failure.message);
      },
    });
  };

  const handleImport = () => {
    if (parsed.length === 0) return;
    onImportToExams({
      sinavAdi: sinavAdi.trim() || `${sinavTipi} Sonuç Fişi (${toYmdLocal(new Date())})`,
      sinavTipi,
      tarih: toYmdLocal(new Date()),
      rows: parsed,
    });
    setNotice(`${parsed.length} ders satırı Deneme & Net Takibi listesine aktarıldı.`);
    setRawText('');
    setSinavAdi('');
  };

  return (
    <section
      aria-label="Deneme sonuç fişi hızlı aktarma"
      data-testid="exam-result-scanner-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileScan className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Deneme Sonuç Fişi &amp; Karne Foto/PDF Okuyucu
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Karne fotoğrafı, PDF veya TXT/CSV yükle; Doğru–Yanlış–Boş otomatik ayrılsın.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-950/40 dark:text-sky-200">
          {isScanningMedia ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {isScanningMedia ? 'Taranıyor...' : 'Foto / PDF / CSV Yükle'}
          <input
            type="file"
            accept="image/*,application/pdf,.txt,.csv,text/plain,text/csv"
            disabled={isScanningMedia}
            onChange={handleFileLoad}
            className="hidden"
          />
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={sinavAdi}
          onChange={(e) => setSinavAdi(e.target.value)}
          placeholder="Deneme adı (ör. Özdebir TYT #3)"
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <select
          aria-label="Deneme türü"
          value={sinavTipi}
          onChange={(e) => setSinavTipi(e.target.value as TrialExamType)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="TYT">TYT</option>
          <option value="AYT">AYT</option>
          <option value="LGS">LGS</option>
        </select>
      </div>

      <textarea
        rows={3}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder={'Örnek:\nTürkçe D: 32 Y: 5 B: 3\nMatematik 28 6 6\nFizik 5D 1Y 1B'}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
      />

      {parsed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/25">
          <div className="flex flex-wrap gap-2 font-mono-tabular">
            {parsed.map((r) => (
              <span key={r.dersAdi} className="font-semibold text-emerald-900 dark:text-emerald-200">
                {r.dersAdi}: {r.dogru}D {r.yanlis}Y {r.bos}B
              </span>
            ))}
          </div>
          <GlassActionButton type="button" variant="primary" size="xs" onClick={handleImport}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Denemelere Aktar ({parsed.length})
          </GlassActionButton>
        </div>
      )}

      {notice && (
        <p className="text-xs font-medium text-sky-800 dark:text-sky-300">{notice}</p>
      )}
    </section>
  );
}

// ===========================================================================
// #4 Paragraf & Okuma Hızı (WPM) Antrenörü
// ===========================================================================

export function ReadingSpeedTrainerCard({ userUid }: { userUid: string }) {
  const storageKey = `timecoach_reading_speed_v1_${userUid}`;
  const [history, setHistory] = useState<ReadingHistoryEntry[]>(() =>
    readPowerJson<ReadingHistoryEntry[]>(storageKey, [])
  );
  const [passageIdx, setPassageIdx] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'reading' | 'quiz' | 'done'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<ReadingHistoryEntry | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const userMutatedRef = useRef(false);

  const passage = READING_PASSAGES[passageIdx % READING_PASSAGES.length];
  const wordCount = useMemo(() => countWordsTr(passage.text), [passage.text]);
  const stats = useMemo(() => computeReadingSpeedStats(history), [history]);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setHistory(readPowerJson<ReadingHistoryEntry[]>(storageKey, []));
    void fetchPowerSuiteScopeResult<ReadingHistoryEntry[]>('reading_history', storageKey, []).then(
      (result) => {
        if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
        writePowerJson(storageKey, result.data);
        setHistory(result.data);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const handleStart = () => {
    startedAtRef.current = Date.now();
    setSelectedOpt(null);
    setLastResult(null);
    setPhase('reading');
  };

  const handleFinishReading = () => {
    const start = startedAtRef.current ?? Date.now();
    const sec = Math.max(3, Math.round((Date.now() - start) / 1000));
    setElapsedSec(sec);
    setPhase('quiz');
  };

  const handleAnswer = (optIdx: number) => {
    setSelectedOpt(optIdx);
    const wpm = Math.max(10, Math.round((wordCount / Math.max(3, elapsedSec)) * 60));
    const entry: ReadingHistoryEntry = {
      id: `read-${Date.now()}`,
      passageId: passage.id,
      passageTitle: passage.title,
      wordCount,
      elapsedSeconds: elapsedSec,
      wpm,
      comprehensionCorrect: optIdx === passage.correctIndex,
      dateKey: toYmdLocal(new Date()),
    };
    const next = [entry, ...history].slice(0, 40);
    userMutatedRef.current = true;
    setHistory(next);
    setLastResult(entry);
    setPhase('done');
    void savePowerSuiteScope('reading_history', storageKey, next);
  };

  return (
    <section
      aria-label="Paragraf ve okuma hızı antrenörü"
      data-testid="reading-speed-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Gauge className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Paragraf &amp; Okuma Hızı (WPM) Antrenörü
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Kronometreli okuma + mini anlama sorusuyla okuma hızını ve doğruluğunu ölç.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 font-mono-tabular text-[11px]">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200">
            Ort: {stats.avgWpm} kel/dk
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
            Doğruluk: %{stats.accuracyPct}
          </span>
        </div>
      </div>

      {phase === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">{passage.title}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{wordCount} kelime</p>
          </div>
          <GlassActionButton type="button" variant="primary" size="xs" onClick={handleStart}>
            Okumayı Başlat
          </GlassActionButton>
        </div>
      )}

      {phase === 'reading' && (
        <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-500/35 dark:bg-[#0d1522]">
          <p className="text-xs font-bold text-sky-900 dark:text-sky-200">{passage.title}</p>
          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{passage.text}</p>
          <div className="flex justify-end">
            <GlassActionButton type="button" variant="primary" size="xs" onClick={handleFinishReading}>
              Bitirdim, Soruyu Göster
            </GlassActionButton>
          </div>
        </div>
      )}

      {phase === 'quiz' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">{passage.question}</p>
          <div className="grid gap-2">
            {passage.options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleAnswer(idx)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs text-slate-800 hover:border-sky-500 hover:bg-sky-50 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-slate-200 dark:hover:border-sky-400"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'done' && lastResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/25">
          <div className="space-y-0.5">
            <p className="font-bold text-emerald-950 dark:text-emerald-200">
              {lastResult.wpm} kelime/dakika ({lastResult.elapsedSeconds} sn)
            </p>
            <p className="text-emerald-800 dark:text-emerald-300">
              {selectedOpt === passage.correctIndex
                ? 'Anlama sorusu doğru cevaplandı.'
                : `Doğru seçenek: ${passage.options[passage.correctIndex]}`}
            </p>
          </div>
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              setPassageIdx((i) => i + 1);
              setPhase('idle');
            }}
          >
            Sonraki Metin
          </GlassActionButton>
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #5 İnteraktif Kavram Haritası Tuvali
// ===========================================================================

export function ConceptMapCanvasCard({ userUid }: { userUid: string }) {
  const storageKey = `timecoach_concept_maps_v1_${userUid}`;
  const defaultMap: ConceptMapDocument = {
    id: 'cm-default',
    dersAdi: 'Biyoloji',
    title: 'Hücre Enerjisi',
    nodes: [
      { id: 'n1', label: 'Glikoz', x: 20, y: 50 },
      { id: 'n2', label: 'Mitokondri', x: 52, y: 30 },
      { id: 'n3', label: 'ATP Enerjisi', x: 82, y: 55 },
    ],
    edges: [
      { id: 'e1', fromId: 'n1', toId: 'n2', label: 'girer' },
      { id: 'e2', fromId: 'n2', toId: 'n3', label: 'üretir' },
    ],
    updatedAt: new Date().toISOString(),
  };

  const [doc, setDoc] = useState<ConceptMapDocument>(() =>
    normalizeConceptMap(readPowerJson<ConceptMapDocument>(storageKey, defaultMap))
  );
  const [newLabel, setNewLabel] = useState('');
  const [connectFrom, setConnectFrom] = useState('');
  const [connectTo, setConnectTo] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    void fetchPowerSuiteScopeResult<ConceptMapDocument>('concept_maps', storageKey, defaultMap).then(
      (result) => {
        const remote = result.data;
        if (!active || userMutatedRef.current || !result.found || !remote || !Array.isArray(remote.nodes)) return;
        const clean = normalizeConceptMap(remote);
        writePowerJson(storageKey, clean);
        setDoc(clean);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: ConceptMapDocument) => {
    const clean = normalizeConceptMap({ ...next, updatedAt: new Date().toISOString() });
    userMutatedRef.current = true;
    setDoc(clean);
    void savePowerSuiteScope('concept_maps', storageKey, clean);
  };

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const idx = doc.nodes.length;
    const x = 16 + ((idx * 23) % 68);
    const y = 22 + ((idx * 29) % 58);
    persist({
      ...doc,
      nodes: [...doc.nodes, { id: `n-${Date.now()}`, label: newLabel.trim(), x, y }],
    });
    setNewLabel('');
  };

  const handleConnect = () => {
    if (!connectFrom || !connectTo || connectFrom === connectTo) return;
    persist({
      ...doc,
      edges: [
        ...doc.edges,
        { id: `e-${Date.now()}`, fromId: connectFrom, toId: connectTo },
      ],
    });
    setConnectFrom('');
    setConnectTo('');
  };

  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));

  return (
    <section
      aria-label="İnteraktif kavram haritası"
      data-testid="concept-map-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div>
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Network className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Kavram Haritası Tuvali · {doc.title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
          Düğüm ekleyip kavramları birbirine bağlayarak görsel özet oluştur.
        </p>
      </div>

      <div className="relative h-64 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d]">
        <svg className="absolute inset-0 h-full w-full pointer-events-none" aria-hidden="true">
          {doc.edges.map((e) => {
            const a = nodeById.get(e.fromId);
            const b = nodeById.get(e.toId);
            if (!a || !b) return null;
            return (
              <line
                key={e.id}
                x1={`${a.x}%`}
                y1={`${a.y}%`}
                x2={`${b.x}%`}
                y2={`${b.y}%`}
                stroke="currentColor"
                className="text-sky-500/70"
                strokeWidth="2"
              />
            );
          })}
        </svg>
        {doc.nodes.map((n) => (
          <div
            key={n.id}
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 shadow-sm dark:border-sky-500/40 dark:bg-[#0f1724] dark:text-white"
          >
            <span>{n.label}</span>
            <button
              type="button"
              aria-label={`${n.label} kavramını sil`}
              onClick={() =>
                persist({
                  ...doc,
                  nodes: doc.nodes.filter((x) => x.id !== n.id),
                  edges: doc.edges.filter((e) => e.fromId !== n.id && e.toId !== n.id),
                })
              }
              className="text-slate-400 hover:text-red-500"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <form onSubmit={handleAddNode} className="flex gap-2">
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Yeni kavram (ör. Oksijen)"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          <GlassActionButton type="submit" variant="primary" size="xs">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Ekle
          </GlassActionButton>
        </form>

        <div className="flex gap-1.5">
          <select
            aria-label="Bağlantı başlangıç kavramı"
            value={connectFrom}
            onChange={(e) => setConnectFrom(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            <option value="">Kimden...</option>
            {doc.nodes.map((n) => (
              <option key={n.id} value={n.id}>{n.label}</option>
            ))}
          </select>
          <select
            aria-label="Bağlantı hedef kavramı"
            value={connectTo}
            onChange={(e) => setConnectTo(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            <option value="">Kime...</option>
            {doc.nodes.map((n) => (
              <option key={n.id} value={n.id}>{n.label}</option>
            ))}
          </select>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleConnect}>
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Bağla
          </GlassActionButton>
        </div>
      </div>
    </section>
  );
}

// ===========================================================================
// #6 Birebir Çalışma Arkadaşı (İkili Taahhüt)
// ===========================================================================

export function StudyBuddyCard({
  userUid,
  completedTodayBlocks = 2,
}: {
  userUid: string;
  completedTodayBlocks?: number;
}) {
  const storageKey = `timecoach_buddy_v1_${userUid}`;
  const today = toYmdLocal(new Date());
  const defaultState: BuddyCommitmentState = {
    partnerName: 'Ece',
    inviteCode: 'ARK-2026',
    dateKey: today,
    myGoalBlocks: 4,
    myCompletedBlocks: completedTodayBlocks,
    myCheckedIn: false,
    partnerGoalBlocks: 4,
    partnerCompletedBlocks: 3,
    partnerCheckedIn: false,
    streakDays: 3,
  };

  const [state, setState] = useState<BuddyCommitmentState>(() =>
    readPowerJson<BuddyCommitmentState>(storageKey, defaultState)
  );
  const [partnerInput, setPartnerInput] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setState(readPowerJson<BuddyCommitmentState>(storageKey, defaultState));
    void fetchPowerSuiteScopeResult<BuddyCommitmentState>('buddy_commitments', storageKey, defaultState).then(
      (result) => {
        if (!active || userMutatedRef.current || !result.found || !result.data || typeof result.data.partnerName !== 'string') return;
        writePowerJson(storageKey, result.data);
        setState(result.data);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    setState((prev) =>
      prev.myCompletedBlocks === completedTodayBlocks
        ? prev
        : { ...prev, myCompletedBlocks: completedTodayBlocks }
    );
  }, [completedTodayBlocks]);

  const persist = (next: BuddyCommitmentState) => {
    userMutatedRef.current = true;
    setState(next);
    void savePowerSuiteScope('buddy_commitments', storageKey, next);
  };

  const progress = useMemo(() => computeBuddyProgress(state), [state]);

  return (
    <section
      aria-label="Birebir çalışma arkadaşı ikili taahhüt"
      data-testid="study-buddy-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Handshake className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Çalışma Arkadaşı · İkili Günlük Taahhüt
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {progress.statusMessage}
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200">
          {state.streakDays} gün ortak seri
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
            <span>Sen</span>
            <span className="font-mono-tabular">
              {state.myCompletedBlocks}/{state.myGoalBlocks} blok (%{progress.myPct})
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-[#1a2230]">
            <div className="h-full bg-sky-500 transition-all" style={{ width: `${progress.myPct}%` }} />
          </div>
          <GlassActionButton
            type="button"
            variant={state.myCheckedIn ? 'secondary' : 'primary'}
            size="xs"
            onClick={() => {
              const nextChecked = !state.myCheckedIn;
              let nextStreak = state.streakDays;
              if (state.partnerCheckedIn) {
                nextStreak = nextChecked
                  ? state.streakDays + 1
                  : Math.max(0, state.streakDays - 1);
              }
              persist({
                ...state,
                myCheckedIn: nextChecked,
                streakDays: nextStreak,
              });
            }}
          >
            {state.myCheckedIn ? 'Gün Sonu Onaylı ✓' : 'Sözümü Tamamladım'}
          </GlassActionButton>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
            <span>{state.partnerName}</span>
            <span className="font-mono-tabular">
              {state.partnerCompletedBlocks}/{state.partnerGoalBlocks} blok (%{progress.partnerPct})
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-[#1a2230]">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress.partnerPct}%` }} />
          </div>
          <div className="flex gap-1.5">
            <input
              value={partnerInput}
              onChange={(e) => setPartnerInput(e.target.value)}
              placeholder="Arkadaş adı değiştir"
              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
            />
            <GlassActionButton
              type="button"
              variant="secondary"
              size="xs"
              onClick={() => {
                if (!partnerInput.trim()) return;
                persist({ ...state, partnerName: partnerInput.trim().slice(0, 30) });
                setPartnerInput('');
              }}
            >
              Güncelle
            </GlassActionButton>
          </div>
        </div>
      </div>
    </section>
  );
}

// ===========================================================================
// #12 Ders Bazlı "Soru Kaçak Trendi" Analizi
// ===========================================================================

export function MistakeLeakTrendCard({ cards }: { cards: MistakeCard[] }) {
  const [subject, setSubject] = useState('ALL');
  const subjects = useMemo(
    () => Array.from(new Set(cards.map((c) => c.dersAdi))).sort((a, b) => a.localeCompare(b, 'tr-TR')),
    [cards]
  );
  const trend = useMemo(() => buildMistakeTrendSeries(cards, subject), [cards, subject]);

  return (
    <section
      aria-label="Soru kaçak trendi analizi"
      data-testid="mistake-leak-trend-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Soru Kaçak Trendi (Hata Nedeni Değişimi)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{trend.trendNote}</p>
        </div>
        <select
          aria-label="Trend dersi filtresi"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="ALL">Tüm Dersler</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {trend.points.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bu filtrede henüz yanlış kartı yok.
        </p>
      ) : (
        <div className="space-y-2.5">
          {trend.points.map((pt) => (
            <div key={pt.periodLabel} className="space-y-1">
              <div className="flex justify-between font-mono-tabular text-[11px] text-slate-700 dark:text-slate-300">
                <span>{pt.periodLabel}</span>
                <span className="font-semibold">{pt.total} hata</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#19202e]">
                {(Object.keys(REASON_LABELS) as MistakeReason[]).map((r) => {
                  const count = pt.byReason[r];
                  if (!count) return null;
                  const pct = (count / pt.total) * 100;
                  return (
                    <div
                      key={r}
                      title={`${REASON_LABELS[r].label}: ${count}`}
                      className={REASON_LABELS[r].color}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
            {(Object.keys(REASON_LABELS) as MistakeReason[]).map((r) => (
              <span key={r} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${REASON_LABELS[r].color}`} />
                {REASON_LABELS[r].label}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
