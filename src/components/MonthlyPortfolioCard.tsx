// src/components/MonthlyPortfolioCard.tsx
// 6) Aylık "Gelişim Hikâyesi" ve Kazanım Portfolyosu (1 Ay / 3 Ay, Yazdır/PDF + Özet Kopyala).

import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Printer,
  TrendingUp,
} from 'lucide-react';
import type {
  AcademicToolkitState,
  FocusSession,
  StudyBlock,
  UserProfile,
} from '../types/timecoach';
import { escapeHtml, toYmdLocal } from '../utils/academicFeatures';
import { buildMonthlyPortfolioReport } from '../utils/purposeFeatures';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

interface MonthlyPortfolioCardProps {
  profile: Pick<UserProfile, 'adSoyad' | 'hedefSinav'>;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState: AcademicToolkitState;
}

export function MonthlyPortfolioCard({
  profile,
  blocks,
  sessions,
  academicState,
}: MonthlyPortfolioCardProps) {
  const [rangeMonths, setRangeMonths] = useState<1 | 3>(1);
  const [copied, setCopied] = useState(false);

  const report = useMemo(
    () =>
      buildMonthlyPortfolioReport({
        profile,
        blocks,
        sessions,
        academicState,
        rangeMonths,
      }),
    [academicState, blocks, profile, rangeMonths, sessions]
  );

  const totalHoursText = `${(report.totalFocusedMinutes / 60).toFixed(1)} sa`;

  const handleCopySummary = async () => {
    const lines = [
      `${report.studentName} · ${report.rangeLabel} Gelişim Portfolyosu (${report.targetExam})`,
      `• Toplam Odak: ${totalHoursText} (${report.totalFocusedMinutes} dk)`,
      `• Program Tutarlılığı: %${report.consistencyPct} (${report.completedBlocks}/${report.plannedBlocks} blok)`,
      report.netDelta !== null
        ? `• Deneme Net Değişimi: ${report.netDelta >= 0 ? `+${report.netDelta}` : report.netDelta} net`
        : '• Deneme Net Değişimi: Henüz karşılaştırmalı deneme yok',
      `• Yanlış Kapatma Oranı: %${report.mistakeClosurePct} (${report.masteredMistakeCards}/${report.totalMistakeCards} kart)`,
      '',
      ...report.narrativeHighlights.map((h) => `- ${h}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // yoksay
    }
  };

  const handleDownloadHtml = () => {
    const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(report.studentName)} - ${escapeHtml(report.rangeLabel)} Gelişim Portfolyosu</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; max-width: 760px; margin: 0 auto; }
  h1 { font-size: 22px; margin-bottom: 4px; }
  .sub { color: #475569; font-size: 13px; margin-bottom: 20px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; }
  .label { font-size: 12px; color: #64748b; }
  .val { font-size: 20px; font-weight: 700; margin-top: 4px; }
  ul { padding-left: 18px; line-height: 1.6; font-size: 14px; }
</style>
</head>
<body>
  <h1>${escapeHtml(report.studentName)} · ${escapeHtml(report.rangeLabel)} Gelişim Portfolyosu</h1>
  <div class="sub">Hedef: ${escapeHtml(report.targetExam)} · Oluşturma: ${escapeHtml(toYmdLocal(new Date(report.generatedAt)))}</div>
  <div class="grid">
    <div class="card"><div class="label">Toplam Odak</div><div class="val">${escapeHtml(totalHoursText)} (${report.totalFocusedMinutes} dk)</div></div>
    <div class="card"><div class="label">Program Tutarlılığı</div><div class="val">%${report.consistencyPct} (${report.completedBlocks}/${report.plannedBlocks} blok)</div></div>
    <div class="card"><div class="label">Deneme Net Değişimi</div><div class="val">${report.netDelta !== null ? (report.netDelta >= 0 ? `+${report.netDelta}` : String(report.netDelta)) : 'Veri bekleniyor'}</div></div>
    <div class="card"><div class="label">Yanlış Pekiştirme</div><div class="val">%${report.mistakeClosurePct} (${report.masteredMistakeCards}/${report.totalMistakeCards} kart)</div></div>
  </div>
  <h2>Öne Çıkan Kazanımlar</h2>
  <ul>${report.narrativeHighlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-gelisim-portfolyosu-${report.rangeMonths}ay-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Aylık Gelişim Hikâyesi ve Kazanım Portfolyosu"
      data-testid="monthly-portfolio-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <TrendingUp className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Gelişim Hikâyesi &amp; Kazanım Portfolyosu
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            {report.studentName} · {report.targetExam} · Uzun dönemli emek ve net ilerleyiş özeti
          </p>
        </div>

        <GlassSegmentedControl<'1' | '3'>
          ariaLabel="Portfolyo zaman aralığı"
          roleMode="tablist"
          value={String(rangeMonths) as '1' | '3'}
          onChange={(val) => setRangeMonths(val === '3' ? 3 : 1)}
          options={[
            { id: '1', label: 'Son 1 Ay' },
            { id: '3', label: 'Son 3 Ay' },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] lg:grid-cols-4">
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Odak Yatırımı</p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
            {totalHoursText}
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            {report.totalFocusedMinutes} dakika
          </p>
        </div>

        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Blok Tutarlılığı</p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-800 dark:text-sky-300">
            %{report.consistencyPct}
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            {report.completedBlocks}/{report.plannedBlocks} blok tamamlandı
          </p>
        </div>

        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Net Gelişimi</p>
          <p
            className={`mt-1 font-mono-tabular text-xl font-bold ${
              report.netDelta !== null && report.netDelta >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {report.netDelta !== null
              ? report.netDelta >= 0
                ? `+${report.netDelta} Net`
                : `${report.netDelta} Net`
              : report.latestNet !== null
              ? `${report.latestNet} Net`
              : '—'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {report.latestNet !== null ? `Son: ${report.latestNet} Net` : 'Deneme bekleniyor'}
          </p>
        </div>

        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Yanlış Pekiştirme</p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
            %{report.mistakeClosurePct}
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            {report.masteredMistakeCards}/{report.totalMistakeCards} kart kapatıldı
          </p>
        </div>
      </div>

      <ul className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
        {report.narrativeHighlights.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <GlassActionButton type="button" variant="secondary" size="sm" onClick={() => void handleCopySummary()}>
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Kopyalandı
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Özeti Kopyala
            </>
          )}
        </GlassActionButton>
        <GlassActionButton type="button" variant="secondary" size="sm" onClick={handleDownloadHtml}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Portfolyo İndir
        </GlassActionButton>
        <GlassActionButton type="button" variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Yazdır / PDF
        </GlassActionButton>
      </div>
    </section>
  );
}
