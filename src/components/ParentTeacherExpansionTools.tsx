// src/components/ParentTeacherExpansionTools.tsx
// Veli, Öğretmen ve Ortak QR araçları:
// #7 WeekendRhythmCard: Hafta Sonu Ritim & Uyku Dengesi Planlayıcısı
// #8 SchoolVsTrialCorrelationCard: Yazılı Notu ↔ Deneme Korelasyon Özeti
// #9 BatchParentMeetingCard: Toplu Veli Toplantısı Dosyası (PDF/Yazdır/HTML)
// #10 ConfidencePollCard: Canlı Konu Güven Yoklaması (1–5)
// #11 QrInviteButton: Gerçek QR Kod üretici modalı (sınıf / oda / veli davet kodu)

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  BarChart2,
  ClipboardList,
  Download,
  Moon,
  Printer,
  QrCode,
  Scale,
  X,
} from 'lucide-react';
import type { ClassGroupSummary, TeacherStudentDetail, TrialExamRecord } from '../types/timecoach';
import {
  type ConfidencePollItem,
  type WeekendRhythmPlan,
  buildBatchParentMeetingHtml,
  buildSafeQrInviteText,
  computeSchoolGradesSummary,
  computeWeekendBalance,
  correlateSchoolVsTrialExams,
  summarizeConfidencePolls,
} from '../utils/expansionSuite12';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import { fetchPowerSuiteScope, fetchPowerSuiteScopeResult, savePowerSuiteScope } from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// #7 Hafta Sonu Ritim & Uyku Dengesi Planlayıcısı
// ===========================================================================

export function WeekendRhythmCard({ studentKey }: { studentKey: string }) {
  const storageKey = `timecoach_weekend_rhythm_v1_${studentKey}`;
  const defaultPlan: WeekendRhythmPlan = {
    restHours: 6,
    hobbyHours: 4,
    recoveryHours: 4,
    sleepStart: '23:30',
    wakeTime: '08:00',
    note: 'Pazar öğleden sonra tamamen ekran dışı aile zamanı.',
  };
  const [plan, setPlan] = useState<WeekendRhythmPlan>(() =>
    readPowerJson<WeekendRhythmPlan>(storageKey, defaultPlan)
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setPlan(readPowerJson<WeekendRhythmPlan>(storageKey, defaultPlan));
    void fetchPowerSuiteScope<WeekendRhythmPlan>('weekend_rhythm', storageKey, defaultPlan).then(
      (remote) => {
        if (!active || userMutatedRef.current || !remote || typeof remote.sleepStart !== 'string') return;
        writePowerJson(storageKey, remote);
        setPlan(remote);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const balance = useMemo(() => computeWeekendBalance(plan), [plan]);

  const handleSave = () => {
    userMutatedRef.current = true;
    void savePowerSuiteScope('weekend_rhythm', storageKey, plan);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <section
      aria-label="Hafta sonu ritim ve uyku dengesi"
      data-testid="weekend-rhythm-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Moon className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Hafta Sonu Ritim &amp; Uyku Dengesi
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Dinlenme, hobi ve telafi saatlerini uyku düzeniyle birlikte ailece dengeleyin.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 dark:border-sky-500/35 dark:bg-[#0f2233] dark:text-sky-200">
          {balance.balanceLabel} · {balance.sleepDurationHours} sa uyku
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
        <label className="space-y-1">
          <span className="text-slate-600 dark:text-slate-300">Dinlenme (sa)</span>
          <input
            type="number"
            min={0}
            max={20}
            value={plan.restHours}
            onChange={(e) => setPlan({ ...plan, restHours: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-600 dark:text-slate-300">Hobi (sa)</span>
          <input
            type="number"
            min={0}
            max={20}
            value={plan.hobbyHours}
            onChange={(e) => setPlan({ ...plan, hobbyHours: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-600 dark:text-slate-300">Telafi (sa)</span>
          <input
            type="number"
            min={0}
            max={20}
            value={plan.recoveryHours}
            onChange={(e) => setPlan({ ...plan, recoveryHours: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-600 dark:text-slate-300">Uyku</span>
          <input
            type="time"
            value={plan.sleepStart}
            onChange={(e) => setPlan({ ...plan, sleepStart: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-600 dark:text-slate-300">Uyanış</span>
          <input
            type="time"
            value={plan.wakeTime}
            onChange={(e) => setPlan({ ...plan, wakeTime: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400">
          Dinlenme &amp; hobi payı: %{balance.restRatioPct}
        </span>
        <GlassActionButton type="button" variant="primary" size="xs" onClick={handleSave}>
          {savedNotice ? 'Kaydedildi ✓' : 'Planı Kaydet'}
        </GlassActionButton>
      </div>
    </section>
  );
}

// ===========================================================================
// #8 Yazılı Notu ↔ Deneme Korelasyon Özeti
// ===========================================================================

export function SchoolVsTrialCorrelationCard({
  studentUid,
  fallbackStudentUids = [],
  exams,
}: {
  studentUid?: string;
  fallbackStudentUids?: string[];
  exams: TrialExamRecord[];
}) {
  const schoolAvg = useMemo(() => {
    const candidateUids = [studentUid, ...fallbackStudentUids].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0
    );
    for (const uid of candidateUids) {
      const rows = readPowerJson<
        Array<{
          id: string;
          dersAdi: string;
          written1: number | null;
          written2: number | null;
          oral: number | null;
          project: number | null;
          updatedAt: string;
        }>
      >(`timecoach_school_grades_v1_${uid}`, []);
      if (rows.length > 0) {
        return computeSchoolGradesSummary(rows).overallAverage;
      }
    }
    return null;
  }, [studentUid, fallbackStudentUids]);

  const correlation = useMemo(
    () => correlateSchoolVsTrialExams({ schoolAverage: schoolAvg, exams }),
    [exams, schoolAvg]
  );

  return (
    <section
      aria-label="Yazılı notu ve deneme korelasyon özeti"
      data-testid="school-trial-correlation-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-2.5"
    >
      <div className="flex items-center gap-2">
        <Scale className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Okul Yazılıları ↔ Deneme Ritmi Özeti
        </h2>
      </div>
      <p className="text-xs font-semibold text-slate-900 dark:text-white">{correlation.headline}</p>
      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        {correlation.guidance}
      </p>
      {correlation.schoolAvg !== null && correlation.trialRatePct !== null && (
        <div className="flex flex-wrap gap-2 font-mono-tabular text-[11px] pt-1">
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 dark:border-[#252d3d] dark:bg-[#07090d]">
            Yazılı Ort: {correlation.schoolAvg}
          </span>
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 dark:border-[#252d3d] dark:bg-[#07090d]">
            Deneme Oranı: %{correlation.trialRatePct}
          </span>
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #9 Toplu Veli Toplantısı Dosyası (HTML/PDF)
// ===========================================================================

export function BatchParentMeetingCard({
  classGroups,
  studentDetailsById = {},
}: {
  classGroups: ClassGroupSummary[];
  studentDetailsById?: Record<number, TeacherStudentDetail | undefined>;
}) {
  const [selectedGroupId, setSelectedGroupId] = useState<number>(classGroups[0]?.grupId ?? 0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (classGroups.length === 0) return;
    if (!classGroups.some((g) => g.grupId === selectedGroupId)) {
      setSelectedGroupId(classGroups[0].grupId);
    }
  }, [classGroups, selectedGroupId]);

  const activeGroup =
    classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0] ?? null;

  const generateHtml = () => {
    if (!activeGroup) return '';
    const assignments = activeGroup.assignments ?? [];
    return buildBatchParentMeetingHtml({
      className: activeGroup.grupAdi,
      students: (activeGroup.uyeler ?? []).map((m) => {
        const detail = studentDetailsById[m.userId];
        const focusMinutes = detail?.toplamOdakDakika ?? 0;
        const completedAssignments = assignments.filter((a) =>
          (a.submissions ?? []).some((t) => t.ogrenciUserId === m.userId)
        ).length;
        return {
          adSoyad: m.adSoyad,
          grupAdi: activeGroup.grupAdi,
          focusMinutes,
          completedAssignments,
          totalAssignments: assignments.length,
          strengths:
            focusMinutes >= 120
              ? ['Haftalık odak istikrarı yüksek', 'Düzenli takip alışkanlığı gelişiyor']
              : ['Sınıf katılımı sürüyor'],
          actionPlan: 'Haftada 3 gün 25 dakikalık kısa tekrar bloklarıyla devam edilmesi önerilir.',
        };
      }),
    });
  };

  const handleDownload = () => {
    const html = generateHtml();
    if (!html || !activeGroup) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veli-toplantisi-${activeGroup.grupId}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`${activeGroup.uyeler?.length ?? 0} öğrenci için toplantı dosyası indirildi.`);
  };

  const handlePrint = () => {
    const html = generateHtml();
    if (!html) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => iframe.remove(), 1200);
      }, 250);
    } else {
      iframe.remove();
    }
  };

  if (classGroups.length === 0) return null;

  return (
    <section
      aria-label="Toplu veli toplantısı dosyası"
      data-testid="batch-parent-meeting-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Toplu Veli Toplantısı Dosyası
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Seçili sınıftaki her öğrenci için tek sayfalık toplantı özet kartı üret.
          </p>
        </div>
        <select
          aria-label="Sınıf seç"
          value={activeGroup?.grupId ?? 0}
          onChange={(e) => setSelectedGroupId(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {classGroups.map((g) => (
            <option key={g.grupId} value={g.grupId}>
              {g.grupAdi} ({g.uyeler?.length ?? 0} öğrenci)
            </option>
          ))}
        </select>
      </div>

      {notice && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{notice}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleDownload}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          HTML İndir
        </GlassActionButton>
        <GlassActionButton type="button" variant="primary" size="xs" onClick={handlePrint}>
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Yazdır / PDF
        </GlassActionButton>
      </div>
    </section>
  );
}

// ===========================================================================
// #10 Canlı Konu Güven Yoklaması (1–5)
// ===========================================================================

export function ConfidencePollCard({ teacherUid }: { teacherUid: string }) {
  const storageKey = `timecoach_confidence_polls_v1_${teacherUid}`;
  const [polls, setPolls] = useState<ConfidencePollItem[]>(() =>
    readPowerJson<ConfidencePollItem[]>(storageKey, [])
  );
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [konu, setKonu] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    void fetchPowerSuiteScopeResult<ConfidencePollItem[]>('confidence_polls', storageKey, []).then(
      (result) => {
        if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
        writePowerJson(storageKey, result.data);
        setPolls(result.data);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: ConfidencePollItem[]) => {
    userMutatedRef.current = true;
    setPolls(next);
    void savePowerSuiteScope('confidence_polls', storageKey, next);
  };

  const analysis = useMemo(() => summarizeConfidencePolls(polls), [polls]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!konu.trim()) return;
    persist([
      {
        id: `poll-${Date.now()}`,
        dersAdi,
        konu: konu.trim().slice(0, 80),
        votes: [],
        createdAt: new Date().toISOString(),
      },
      ...polls,
    ]);
    setKonu('');
  };

  const addVote = (pollId: string, score: number) => {
    persist(
      polls.map((p) => (p.id === pollId ? { ...p, votes: [...p.votes, score].slice(-120) } : p))
    );
  };

  return (
    <section
      aria-label="Canlı konu güven yoklaması"
      data-testid="confidence-poll-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Konu Güven Yoklaması (1–5)
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Ortalama 3.2 altındaki konular otomatik telafi önerisi olarak işaretlenir.
        </p>
      </div>

      <form onSubmit={handleCreate} className="grid gap-2 sm:grid-cols-4">
        <select
          aria-label="Yoklama dersi"
          value={dersAdi}
          onChange={(e) => setDersAdi(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {['Matematik', 'Fizik', 'Kimya', 'Biyoloji', 'Türkçe', 'Tarih'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          value={konu}
          onChange={(e) => setKonu(e.target.value)}
          placeholder="Örn: İntegral Alan"
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton type="submit" variant="primary" size="xs">
          Yoklama Aç
        </GlassActionButton>
      </form>

      {analysis.summaries.length > 0 && (
        <div className="space-y-2.5">
          {analysis.summaries.map((s) => (
            <div
              key={s.id}
              className={`rounded-xl border p-3 text-xs space-y-2 ${
                s.needsRemedial
                  ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-950/20'
                  : 'border-slate-200 bg-slate-50/70 dark:border-[#1f2633] dark:bg-[#07090d]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {s.dersAdi} · {s.konu}
                </span>
                <span className="font-mono-tabular text-[11px] font-bold">
                  {s.voteCount > 0 ? `${s.avgScore}/5 (${s.voteCount} oy)` : 'Oy bekleniyor'}
                  {s.needsRemedial ? ' · Telafi Önerilir' : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => addVote(s.id, score)}
                    className="h-7 w-7 rounded-lg border border-slate-300 bg-white font-mono-tabular text-xs font-bold text-slate-900 transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white dark:hover:border-sky-400 dark:hover:bg-sky-950/70"
                  >
                    {score}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => persist(polls.filter((p) => p.id !== s.id))}
                  className="ml-auto text-[11px] text-slate-400 hover:text-red-500"
                >
                  Kaldır
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #11 QR Kod Davet Modalı (Sınıf / Oda / Veli Eşleştirme)
// ===========================================================================

export function QrInviteButton({
  kind,
  code,
  label = 'QR Kod',
}: {
  kind: 'class' | 'room' | 'parent';
  code: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dataUrl, setDataUrl] = useState<string>('');
  const payload = useMemo(() => buildSafeQrInviteText(kind, code), [code, kind]);

  useEffect(() => {
    if (!open || !payload) return;
    let active = true;
    void QRCode.toDataURL(payload, { width: 240, margin: 2 })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      active = false;
      window.removeEventListener('keydown', onEsc);
    };
  }, [open, payload]);

  if (!payload) return null;

  return (
    <>
      <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => setOpen(true)}>
        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </GlassActionButton>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QR Davet Kodu"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4 text-center dark:border-[#252d3d] dark:bg-[#0d1118]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">QR Davet Kodu</span>
                <button
                  type="button"
                  aria-label="QR penceresini kapat"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {dataUrl ? (
                <img
                  src={dataUrl}
                  alt={`Davet kodu QR: ${code}`}
                  className="mx-auto h-52 w-52 rounded-xl border border-slate-200 bg-white p-2"
                />
              ) : (
                <p className="text-xs text-slate-500">QR oluşturuluyor...</p>
              )}

              <p className="font-mono-tabular text-sm font-bold text-sky-700 dark:text-sky-400">
                {code}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Kamerayla okutarak veya kodu yazarak doğrudan katılabilirsiniz.
              </p>

              {dataUrl && (
                <a
                  href={dataUrl}
                  download={`timecoach-qr-${code}.png`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  PNG İndir
                </a>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
