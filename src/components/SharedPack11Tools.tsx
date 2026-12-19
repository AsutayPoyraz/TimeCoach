// src/components/SharedPack11Tools.tsx
// Ortak modüller:
// #11 "Sade / Detaylı" Görünüm Profili Seçici
// #12 Otomatik Haftalık Özet Bülteni (Pazar özeti + kopyalama + yazdırma)

import { useEffect, useMemo, useState } from 'react';
import { Bell, Copy, LayoutGrid, Printer } from 'lucide-react';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { readPowerJson } from '../utils/powerSuite';
import {
  fetchPowerSuiteScopeResult,
  savePowerSuiteScope,
} from '../utils/powerSuiteSync';
import {
  DEFAULT_WEEKLY_DIGEST_PREFS,
  buildWeeklyDigestPrintableHtml,
  buildWeeklyDigestSummary,
  type WeeklyDigestPrefs,
} from '../utils/featurePack11';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

// ===========================================================================
// #11 "Sade / Detaylı" Görünüm Profili Kartı (Profil ekranında görünür)
// ===========================================================================

export function UiDensityPreferenceCard({ userKey }: { userKey: string }) {
  const { uiDensity, setUiDensity, hydrateUiDensity, uiDensityChangeSeq } = useThemeA11y();
  const storageKey = `timecoach_ui_density_v1_${userKey}`;

  useEffect(() => {
    if (uiDensityChangeSeq > 0) return;
    let active = true;
    void fetchPowerSuiteScopeResult<'sade' | 'detayli'>(
      'ui_density',
      storageKey,
      uiDensity
    ).then((res) => {
      if (active && res.found && (res.data === 'sade' || res.data === 'detayli')) {
        hydrateUiDensity(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey, uiDensityChangeSeq]);

  const handleChange = (mode: 'sade' | 'detayli') => {
    setUiDensity(mode);
    void savePowerSuiteScope('ui_density', storageKey, mode);
  };

  return (
    <section
      aria-label="Görünüm profili ayarı"
      data-testid="ui-density-pref-card"
      className="tc-glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="max-w-xl">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Görünüm Profili (Sade / Detaylı)
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          “Sade” modda yalnızca temel planlama, deneme ve tekrar araçları gösterilir; ikincil gelişmiş kartlar gizlenir.
        </p>
      </div>
      <GlassSegmentedControl<'sade' | 'detayli'>
        ariaLabel="Görünüm profili seçimi"
        roleMode="group"
        size="xs"
        value={uiDensity}
        onChange={handleChange}
        options={[
          { id: 'sade', label: 'Sade Mod' },
          { id: 'detayli', label: 'Detaylı Mod' },
        ]}
      />
    </section>
  );
}

// ===========================================================================
// #12 Otomatik Haftalık Özet Bülteni
// ===========================================================================

export function WeeklyDigestNewsletterCard({
  userKey,
  role,
  displayName,
  completedMinutes,
  completedBlocks,
  totalBlocks,
  latestNet,
  topSubject,
}: {
  userKey: string;
  role: 'ogrenci' | 'veli' | 'ogretmen';
  displayName: string;
  completedMinutes: number;
  completedBlocks: number;
  totalBlocks: number;
  latestNet?: number | null;
  topSubject?: string | null;
}) {
  const storageKey = `timecoach_weekly_digest_prefs_v1_${userKey}`;
  const [prefs, setPrefs] = useState<WeeklyDigestPrefs>(() =>
    readPowerJson<WeeklyDigestPrefs>(storageKey, DEFAULT_WEEKLY_DIGEST_PREFS)
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setPrefs(readPowerJson<WeeklyDigestPrefs>(storageKey, DEFAULT_WEEKLY_DIGEST_PREFS));
    setNotice(null);
    let active = true;
    void fetchPowerSuiteScopeResult<WeeklyDigestPrefs>(
      'weekly_digest_prefs',
      storageKey,
      DEFAULT_WEEKLY_DIGEST_PREFS
    ).then((res) => {
      if (active && res.found && res.data && typeof res.data === 'object') {
        setPrefs({
          sundayReminderEnabled: res.data.sundayReminderEnabled !== false,
          lastViewedWeekKey: res.data.lastViewedWeekKey ?? null,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const summary = useMemo(
    () =>
      buildWeeklyDigestSummary({
        role,
        displayName,
        completedMinutes,
        completedBlocks,
        totalBlocks,
        latestNet,
        topSubject,
      }),
    [role, displayName, completedMinutes, completedBlocks, totalBlocks, latestNet, topSubject]
  );

  const toggleSundayReminder = () => {
    const next: WeeklyDigestPrefs = {
      ...prefs,
      sundayReminderEnabled: !prefs.sundayReminderEnabled,
    };
    setPrefs(next);
    void savePowerSuiteScope('weekly_digest_prefs', storageKey, next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary.plainText);
      setNotice('Haftalık özet bülteni panoya kopyalandı.');
    } catch {
      setNotice('Panoya kopyalanamadı; yazdırmayı deneyebilirsin.');
    }
  };

  const handlePrint = () => {
    const html = buildWeeklyDigestPrintableHtml(summary, displayName);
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

  return (
    <section
      aria-label="Otomatik haftalık özet bülteni"
      data-testid="weekly-digest-newsletter-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            {summary.title} ({summary.roleLabel})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Haftalık odak, tamamlama ve yeni hafta önceliklerinin otomatik özeti.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.sundayReminderEnabled}
              onChange={toggleSundayReminder}
              className="h-3.5 w-3.5 accent-sky-500"
            />
            Pazar özeti hatırlat
          </label>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => void handleCopy()}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Kopyala
          </GlassActionButton>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={handlePrint}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Yazdır / PDF
          </GlassActionButton>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-4 text-xs">
        {summary.metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</p>
            <p className="mt-0.5 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <div className="rounded-xl border border-slate-200 bg-white/75 p-3 space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="font-semibold text-slate-900 dark:text-white">Bu Hafta Öne Çıkanlar</p>
          <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
            {summary.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-1 dark:border-sky-500/35 dark:bg-sky-950/25">
          <p className="font-semibold text-sky-900 dark:text-sky-200">Gelecek Hafta Öncelikleri</p>
          <ol className="list-decimal pl-4 space-y-1 text-sky-950 dark:text-sky-100">
            {summary.nextWeekFocus.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ol>
        </div>
      </div>

      {notice && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}
    </section>
  );
}
