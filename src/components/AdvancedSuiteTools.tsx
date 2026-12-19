// src/components/AdvancedSuiteTools.tsx
// Yeni öğrenci, veli, öğretmen ve topluluk araçları:
// - TargetScoreRoadmapCard: Hedef Net → Tahmini Puan Kapatma Yol Haritası
// - MistakeBookletExportCard: Filtrelenebilir Yazdırılabilir Yanlış Kitapçığı (HTML/PDF)
// - FocusHeatmap90Card: 90 Günlük Çalışma Isı Haritası + Ortam Sesi / Saat Verimliliği
// - VideoResourcesPanel: Güvenli HTTP/HTTPS Video & Oynatma Listesi Takibi
// - WebPushSettingsCard: Arka Plan Push Bildirimleri (VAPID) + Tarayıcı Geri Dönüşü
// - TeamFocusMarathonCard: Rekabetsiz Takım Odak Maratonu & Rozetler

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Flame,
  PlayCircle,
  Plus,
  Printer,
  Target,
  Trash2,
  Users,
  Volume2,
  Clock,
  Download,
} from 'lucide-react';
import type {
  FocusSession,
  MistakeCard,
  MistakeDifficulty,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach';
import { toYmdLocal } from '../utils/academicFeatures';
import {
  type VideoResourceItem,
  build90DayFocusHeatmap,
  buildPrintableMistakeBookletHtml,
  buildTargetScoreRoadmap,
  computeTeamFocusMarathon,
  filterMistakesForBooklet,
  mergeTeamGoalMap,
  normalizeSafeHttpUrl,
  summarizeFocusBySoundAndHour,
} from '../utils/advancedSuite';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import {
  fetchPowerSuiteScopeResult,
  fetchPushPreferences,
  fetchSharedTeamGoalHours,
  getPowerSuiteAuthHeaders,
  savePowerSuiteScope,
  savePushPreferences,
  saveSharedTeamGoalHours,
  sendTestWebPush,
} from '../utils/powerSuiteSync';
import {
  DEFAULT_PUSH_PREFS,
  PUSH_PREFS_STORAGE_KEY,
  type PushNotificationPrefs,
  normalizePushPrefs,
} from '../utils/qualitySuite';
import { GlassActionButton } from './GlassMotionControls';

const VIDEO_SUBJECTS = [
  'Matematik',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Türkçe',
  'Edebiyat',
  'Tarih',
  'Coğrafya',
  'Fen Bilimleri',
  'Genel',
];

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    view[i] = rawData.charCodeAt(i);
  }
  return buffer;
}

// ===========================================================================
// 1) Hedef Net / Puan Kapatma Yol Haritası
// ===========================================================================

export function TargetScoreRoadmapCard({
  targetExam,
  hedefNet,
  exams,
}: {
  targetExam: string;
  hedefNet: number | null;
  exams: TrialExamRecord[];
}) {
  const roadmap = useMemo(
    () => buildTargetScoreRoadmap({ targetExam, hedefNet, exams }),
    [exams, hedefNet, targetExam]
  );

  if (!roadmap) {
    return (
      <section className="tc-glass-panel rounded-2xl p-5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Hedef Puan &amp; Net Kapatma Yol Haritası
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Yukarıdaki deneme bölümünden bir <strong>Hedef Net</strong> belirlediğinde, tahmini puan farkı ve hangi dersten kaç net eklemen gerektiği burada otomatik hesaplanır.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Hedef puan ve net kapatma yol haritası"
      data-testid="target-score-roadmap-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Hedef Puan &amp; Net Kapatma Yol Haritası ({roadmap.examType})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Mevcut netinden hedef puana ulaşmak için en yüksek katsayılı ders dağılımı önerisi.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 dark:border-sky-500/35 dark:bg-[#0f2538] dark:text-sky-200">
          Kalan: {roadmap.remainingNet} net (~{roadmap.estimatedScoreGap} puan)
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-tabular text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Mevcut Net</p>
          <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">{roadmap.currentNet}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Hedef Net</p>
          <p className="mt-1 text-base font-bold text-sky-700 dark:text-sky-300">{roadmap.targetNet}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Tahmini Puan</p>
          <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">{roadmap.estimatedCurrentScore}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Hedef Puan</p>
          <p className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-400">{roadmap.estimatedTargetScore}</p>
        </div>
      </div>

      {roadmap.suggestions.length === 0 ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          Harika! Son denemen hedef netine ulaştı veya geçti. Yeni bir üst hedef belirleyebilirsin.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {roadmap.suggestions.map((s) => (
            <div
              key={s.dersAdi}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <p className="font-bold text-slate-900 dark:text-white">{s.dersAdi}</p>
              <p className="mt-1 font-mono-tabular font-semibold text-sky-700 dark:text-sky-300">
                +{s.suggestedNetGain} net ≈ +{s.estimatedScoreGain} puan
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Katsayı etkisi: {s.weightFactor}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 2) Kişisel Yanlış Kitapçığı (Yazdırılabilir PDF / HTML)
// ===========================================================================

export function MistakeBookletExportCard({
  studentName,
  targetExam,
  cards,
}: {
  studentName: string;
  targetExam: string;
  cards: MistakeCard[];
}) {
  const [subject, setSubject] = useState('ALL');
  const [difficulty, setDifficulty] = useState<'ALL' | MistakeDifficulty>('ALL');
  const [onlyDue, setOnlyDue] = useState(false);
  const [includeHints, setIncludeHints] = useState(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const subjects = useMemo(() => {
    const uniq = new Set(cards.map((c) => c.dersAdi));
    return ['ALL', ...Array.from(uniq)];
  }, [cards]);

  const filtered = useMemo(
    () =>
      filterMistakesForBooklet(cards, {
        subject,
        difficulty,
        onlyDue,
        includeHints,
        includeAnswerKey,
      }),
    [cards, difficulty, includeAnswerKey, includeHints, onlyDue, subject]
  );

  const buildHtml = () =>
    buildPrintableMistakeBookletHtml({
      studentName,
      targetExam,
      cards: filtered,
      includeHints,
      includeAnswerKey,
    });

  const handleDownloadBooklet = () => {
    const html = buildHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yanlis-kitapcigi-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNotice(`${filtered.length} soruluk kişisel yanlış kitapçığı HTML olarak indirildi.`);
  };

  const handlePrintBooklet = () => {
    const html = buildHtml();
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // yoksay
      }
      window.setTimeout(() => iframe.remove(), 1500);
    };
    setNotice('Yazdırma penceresi açıldı (PDF olarak kaydedebilirsin).');
  };

  return (
    <section
      aria-label="Kişisel yanlış kitapçığı dışa aktarımı"
      data-testid="mistake-booklet-export-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Kişisel Yanlış Kitapçığı (Yazdırılabilir PDF / HTML)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Seçili kartlardan çözüm alanlı ve sonunda tekrar özeti bulunan sınav kitapçığı oluştur.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200">
          {filtered.length} / {cards.length} kart
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="Kitapçık dersi"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s === 'ALL' ? 'Tüm Dersler' : s}
            </option>
          ))}
        </select>

        <select
          aria-label="Kitapçık zorluğu"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as 'ALL' | MistakeDifficulty)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="ALL">Tüm Zorluklar</option>
          <option value="kolay">Kolay</option>
          <option value="orta">Orta</option>
          <option value="zor">Zor</option>
        </select>

        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={onlyDue}
            onChange={(e) => setOnlyDue(e.target.checked)}
            className="accent-sky-600"
          />
          Yalnızca Tekrar Zamanı Gelenler
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeHints}
            onChange={(e) => setIncludeHints(e.target.checked)}
            className="accent-sky-600"
          />
          İpuçlarını Dahil Et
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeAnswerKey}
            onChange={(e) => setIncludeAnswerKey(e.target.checked)}
            className="accent-sky-600"
          />
          Son Sayfaya Özet Anahtar
        </label>
      </div>

      {notice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <GlassActionButton
          type="button"
          variant="secondary"
          size="xs"
          disabled={filtered.length === 0}
          onClick={handleDownloadBooklet}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Kitapçık İndir (HTML)
        </GlassActionButton>
        <GlassActionButton
          type="button"
          variant="primary"
          size="xs"
          disabled={filtered.length === 0}
          onClick={handlePrintBooklet}
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Yazdır / PDF Kaydet
        </GlassActionButton>
      </div>
    </section>
  );
}

// ===========================================================================
// 3) 90 Günlük Çalışma Isı Haritası & Ortam Sesi / Saat Verimlilik Özeti
// ===========================================================================

export function FocusHeatmap90Card({
  sessions,
  blocks,
}: {
  sessions: FocusSession[];
  blocks: StudyBlock[];
}) {
  const heatmap = useMemo(() => build90DayFocusHeatmap(sessions, blocks), [blocks, sessions]);
  const efficiency = useMemo(() => summarizeFocusBySoundAndHour(sessions, blocks), [blocks, sessions]);

  const toneClass = (level: 0 | 1 | 2 | 3 | 4) => {
    if (level === 4) return 'bg-sky-700 border-sky-800 dark:bg-sky-400 dark:border-sky-300';
    if (level === 3) return 'bg-sky-500 border-sky-600 dark:bg-sky-500/80 dark:border-sky-400';
    if (level === 2) return 'bg-sky-300 border-sky-400 dark:bg-sky-700 dark:border-sky-600';
    if (level === 1) return 'bg-sky-100 border-sky-200 dark:bg-sky-950/70 dark:border-sky-900';
    return 'bg-slate-100 border-slate-200 dark:bg-[#11161f] dark:border-[#1f2633]';
  };

  return (
    <section
      aria-label="90 Günlük Çalışma Isı Haritası ve Verimlilik Analizi"
      data-testid="focus-heatmap-90-card"
      className="tc-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Flame className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            90 Günlük Çalışma Isı Haritası &amp; Verimlilik Analizi
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Son 3 aydaki sürekliliğin, en uzun serin ve hangi saat/ortam sesinde en verimli odaklandığın.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 font-mono-tabular text-[11px]">
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200">
            Aktif: {heatmap.activeDays90d}/90 gün
          </span>
          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
            En Uzun Seri: {heatmap.longestStreakDays} gün
          </span>
          <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-200">
            Toplam: {(heatmap.totalMinutes90d / 60).toFixed(1)} sa
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] sm:grid-cols-[repeat(18,minmax(0,1fr))] lg:grid-cols-[repeat(30,minmax(0,1fr))] gap-1" role="img" aria-label="90 günlük odak yoğunluğu grafiği">
        {heatmap.days.map((d) => (
          <div
            key={d.dateKey}
            title={`${d.dateKey}: ${d.minutes} dk`}
            className={`aspect-square rounded-[4px] border transition-transform hover:scale-125 ${toneClass(d.level)}`}
          />
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Derslere Göre Odak Dağılımı
            {efficiency.bestSoundLabel && (
              <span className="ml-auto text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Lider: {efficiency.bestSoundLabel}
              </span>
            )}
          </p>
          {efficiency.bySound.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Henüz odak oturumu kaydı yok.</p>
          ) : (
            <div className="space-y-1.5">
              {efficiency.bySound.map((b) => (
                <div key={b.key} className="flex items-center justify-between text-xs font-mono-tabular">
                  <span className="text-slate-700 dark:text-slate-300">{b.label}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {b.totalMinutes} dk · ort {b.avgMinutes} dk
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Günün Saatlerine Göre Verim
            {efficiency.bestPeriodLabel && (
              <span className="ml-auto text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Zirve: {efficiency.bestPeriodLabel}
              </span>
            )}
          </p>
          {efficiency.byPeriod.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Henüz saat dağılımı oluşmadı.</p>
          ) : (
            <div className="space-y-1.5">
              {efficiency.byPeriod.map((b) => (
                <div key={b.key} className="flex items-center justify-between text-xs font-mono-tabular">
                  <span className="text-slate-700 dark:text-slate-300">{b.label}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {b.totalMinutes} dk · %{b.completionRatePct} tamam
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ===========================================================================
// 4) Video & Oynatma Listesi Kaynak Takibi (Güvenli URL Doğrulamalı)
// ===========================================================================

export function VideoResourcesPanel({ userUid }: { userUid: string }) {
  const storageKey = `timecoach_videos_v1_${userUid}`;
  const [items, setItems] = useState<VideoResourceItem[]>(() =>
    readPowerJson<VideoResourceItem[]>(storageKey, [])
  );
  const [dersAdi, setDersAdi] = useState('Matematik');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const loadedKeyRef = useRef(storageKey);
  const hydratedRef = useRef<string | null>(null);
  const skipNextSaveRef = useRef(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    hydratedRef.current = null;
    userMutatedRef.current = false;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      skipNextSaveRef.current = true;
      setItems(readPowerJson<VideoResourceItem[]>(storageKey, []));
    }
    void fetchPowerSuiteScopeResult<VideoResourceItem[]>('video_resources', storageKey, []).then(
      (result) => {
        if (!active) return;
        hydratedRef.current = storageKey;
        if (!userMutatedRef.current && result.found && Array.isArray(result.data)) {
          skipNextSaveRef.current = true;
          setItems(result.data.filter((v) => v && normalizeSafeHttpUrl(v.url)));
        }
      }
    );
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
    if (hydratedRef.current === storageKey && userMutatedRef.current) {
      void savePowerSuiteScope('video_resources', storageKey, items);
    } else if (userMutatedRef.current) {
      writePowerJson(storageKey, items);
    }
  }, [items, storageKey]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const safeUrl = normalizeSafeHttpUrl(url);
    if (!title.trim()) {
      setError('Video veya oynatma listesi başlığı gir.');
      return;
    }
    if (!safeUrl) {
      setError('Yalnızca geçerli https:// veya http:// bağlantıları eklenebilir.');
      return;
    }
    userMutatedRef.current = true;
    setItems((prev) => [
      {
        id: `vid-${Date.now()}`,
        dersAdi,
        title: title.trim().slice(0, 120),
        url: safeUrl,
        watched: false,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setTitle('');
    setUrl('');
  };

  const watchedCount = items.filter((i) => i.watched).length;

  return (
    <section
      aria-label="Video ve oynatma listesi kaynakları"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PlayCircle className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Video &amp; Oynatma Listesi Kaynakları
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Ders bazlı güvenilir eğitim videolarını kaydet ve izlenme durumunu takip et.
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
          {watchedCount}/{items.length} izlendi
        </span>
      </div>

      <form onSubmit={handleAdd} className="grid gap-2 sm:grid-cols-4 items-center">
        <select
          aria-label="Video dersi"
          value={dersAdi}
          onChange={(e) => setDersAdi(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {VIDEO_SUBJECTS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Örn: Türev Full Tekrar"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/..."
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton type="submit" variant="primary" size="xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Video Ekle
        </GlassActionButton>
      </form>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/35 dark:text-red-200">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Henüz kayıtlı video veya oynatma listesi yok. Yukarıdan güvenilir bir bağlantı ekleyebilirsin.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const safeHref = normalizeSafeHttpUrl(item.url);
            if (!safeHref) return null;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    aria-label={`${item.title} izlendi`}
                    checked={item.watched}
                    onChange={() => {
                      userMutatedRef.current = true;
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, watched: !x.watched } : x))
                      );
                    }}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <div className="min-w-0">
                    <p
                      className={`font-semibold truncate ${
                        item.watched
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-[11px] text-sky-700 dark:text-sky-300">{item.dersAdi}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-500/35 dark:bg-[#0d1017] dark:text-sky-300"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    Aç
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      userMutatedRef.current = true;
                      setItems((prev) => prev.filter((x) => x.id !== item.id));
                    }}
                    aria-label="Videoyu sil"
                    className="rounded p-1 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// 5) Gerçek Arka Plan Push Bildirimleri (Web Push / VAPID + Geri Dönüş)
// ===========================================================================

export function WebPushSettingsCard({ authMode }: { authMode: 'supabase' | 'demo' }) {
  const [supported] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window
  );
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [serverConfigured, setServerConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<PushNotificationPrefs>(() =>
    normalizePushPrefs(readPowerJson<PushNotificationPrefs>(PUSH_PREFS_STORAGE_KEY, DEFAULT_PUSH_PREFS))
  );

  useEffect(() => {
    let active = true;
    void fetchPushPreferences<PushNotificationPrefs>(
      PUSH_PREFS_STORAGE_KEY,
      DEFAULT_PUSH_PREFS
    ).then((remote) => {
      if (active) setPrefs(normalizePushPrefs(remote));
    });
    if (authMode !== 'supabase') return () => { active = false; };
    void getPowerSuiteAuthHeaders()
      .then((headers) => {
        if (!active || !headers) return null;
        return fetch('/api/push/status', { headers });
      })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setServerConfigured(Boolean(data.configured));
        setPublicKey(typeof data.publicKey === 'string' ? data.publicKey : null);
      })
      .catch(() => {
        // yoksay
      });
    return () => {
      active = false;
    };
  }, [authMode]);

  const updatePrefs = (patch: Partial<PushNotificationPrefs>) => {
    const next = normalizePushPrefs({ ...prefs, ...patch });
    setPrefs(next);
    void savePushPreferences(PUSH_PREFS_STORAGE_KEY, next);
  };

  const handleSendTest = async () => {
    setBusy(true);
    setStatusText(null);
    try {
      const serverRes = await sendTestWebPush();
      if (serverRes.ok && serverRes.sentCount > 0) {
        setStatusText(serverRes.message);
        return;
      }
      if (supported && Notification.permission === 'granted') {
        new Notification('TimeCoach AI Test Bildirimi', {
          body: 'Tarayıcı bildirimleri ve sessiz saat ayarların aktif.',
        });
        setStatusText(
          serverRes.configured
            ? `${serverRes.message} Yerel tarayıcı önizlemesi gösterildi.`
            : 'Tarayıcı içi test bildirimi gösterildi (sunucu VAPID anahtarları tanımlı değil).'
        );
        return;
      }
      setStatusText(serverRes.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (!supported) {
      setStatusText('Bu tarayıcı bildirim özelliğini desteklemiyor.');
      return;
    }
    setBusy(true);
    setStatusText(null);
    try {
      const nextPerm = await Notification.requestPermission();
      setPermission(nextPerm);
      if (nextPerm !== 'granted') {
        setStatusText('Bildirim izni verilmedi. Tarayıcı ayarlarından istediğiniz zaman açabilirsiniz.');
        return;
      }

      if (serverConfigured && publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
        const headers = await getPowerSuiteAuthHeaders();
        if (!headers) {
          setStatusText('Oturum doğrulaması alınamadı; tarayıcı içi uyarılar aktif kalacak.');
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
        const res = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers,
          body: JSON.stringify(sub.toJSON()),
        });
        if (res.ok) {
          setStatusText('Arka plan Web Push bildirimleri başarıyla etkinleştirildi.');
          return;
        }
      }

      setStatusText(
        'Tarayıcı bildirim izni açıldı. Uygulama kapalıyken push almak için sunucu ayarlarında VAPID anahtarlarının tanımlanması gerekir.'
      );
    } catch {
      setStatusText('Bildirim aboneliği tamamlanamadı; tarayıcı içi uyarılar aktif kalacak.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Arka plan bildirim ayarları"
      data-testid="web-push-settings-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Anlık &amp; Arka Plan Bildirimleri (Web Push)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Odak onayı istekleri ve öğretmen mesajları için tarayıcı bildirimlerini yönetin.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300">
          {permission === 'granted'
            ? serverConfigured
              ? 'Arka Plan Push Hazır'
              : 'Tarayıcı İzni Açık'
            : permission === 'denied'
              ? 'İzin Engelli'
              : 'Kapalı'}
        </span>
      </div>

      {statusText && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/30 dark:text-sky-200">
          {statusText}
        </p>
      )}

      <div className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-3 dark:border-[#1f2633] dark:bg-[#07090d]">
        <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={prefs.quietHoursEnabled}
            onChange={(e) => updatePrefs({ quietHoursEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          Sessiz Saatler
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="time"
            aria-label="Sessiz saat başlangıcı"
            value={prefs.quietStart}
            onChange={(e) => updatePrefs({ quietStart: e.target.value })}
            disabled={!prefs.quietHoursEnabled}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs text-slate-900 disabled:opacity-50 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
          />
          <span className="text-slate-400">–</span>
          <input
            type="time"
            aria-label="Sessiz saat bitişi"
            value={prefs.quietEnd}
            onChange={(e) => updatePrefs({ quietEnd: e.target.value })}
            disabled={!prefs.quietHoursEnabled}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs text-slate-900 disabled:opacity-50 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
          />
        </div>
        <label className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
          <span>Blok öncesi (dk)</span>
          <input
            type="number"
            min={5}
            max={60}
            step={5}
            aria-label="Blok öncesi bildirim dakikası"
            value={prefs.blockReminderMinutes}
            onChange={(e) => updatePrefs({ blockReminderMinutes: Number(e.target.value) || 10 })}
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400">
          {serverConfigured
            ? 'Sunucu VAPID anahtarları tanımlı; cihaz aboneliği ve gönderim hazır.'
            : 'VAPID ortam değişkenleri ayarlanmadığında sessiz saatlere uyumlu tarayıcı içi bildirim modu kullanılır.'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            disabled={busy || !supported}
            onClick={() => void handleSendTest()}
          >
            Test Bildirimi Gönder
          </GlassActionButton>
          {authMode === 'supabase' && permission === 'granted' && (
            <GlassActionButton
              type="button"
              variant="secondary"
              size="xs"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  let endpoint = '';
                  if ('serviceWorker' in navigator && 'PushManager' in window) {
                    const reg = await navigator.serviceWorker.ready;
                    const existing = await reg.pushManager.getSubscription();
                    if (existing) {
                      endpoint = existing.endpoint;
                      await existing.unsubscribe();
                    }
                  }
                  const headers = await getPowerSuiteAuthHeaders();
                  if (headers) {
                    await fetch('/api/push/subscribe', {
                      method: 'DELETE',
                      headers,
                      body: JSON.stringify({ endpoint }),
                    });
                  }
                  setStatusText('Bu cihazdaki arka plan bildirim aboneliği kaldırıldı.');
                } catch {
                  setStatusText('Abonelik kaldırılırken bir hata oluştu.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Aboneliği Kaldır
            </GlassActionButton>
          )}
          <GlassActionButton
            type="button"
            variant="primary"
            size="xs"
            disabled={busy || !supported}
            onClick={() => void handleEnableNotifications()}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {permission === 'granted' ? 'Push Kaydını Yenile' : 'Bildirimleri Aç'}
          </GlassActionButton>
        </div>
      </div>
    </section>
  );
}

// ===========================================================================
// 6) Takım Hedefi & Ortak Odak Maratonu (Rekabetsiz)
// ===========================================================================

export function TeamFocusMarathonCard({
  scopeKey,
  teamName,
  completedMinutes,
  canEditGoal = false,
}: {
  scopeKey: string;
  teamName: string;
  completedMinutes: number;
  canEditGoal?: boolean;
}) {
  const sharedStorageKey = 'timecoach_team_marathon_goals_v1';
  const [goalsMap, setGoalsMap] = useState<Record<string, number>>(() =>
    mergeTeamGoalMap(
      readPowerJson<Record<string, number>>(`timecoach_team_marathon_v1_${scopeKey}`, {}),
      readPowerJson<Record<string, number>>(sharedStorageKey, {})
    )
  );
  const [goalHoursInput, setGoalHoursInput] = useState<number>(() => goalsMap[scopeKey] ?? 50);

  useEffect(() => {
    let active = true;
    const localMerged = mergeTeamGoalMap(
      readPowerJson<Record<string, number>>(`timecoach_team_marathon_v1_${scopeKey}`, {}),
      readPowerJson<Record<string, number>>(sharedStorageKey, {})
    );
    setGoalsMap(localMerged);
    setGoalHoursInput(localMerged[scopeKey] ?? 50);

    void fetchSharedTeamGoalHours(scopeKey).then((sharedHours) => {
      if (!active || sharedHours === null) return;
      const merged = mergeTeamGoalMap(
        readPowerJson<Record<string, number>>(sharedStorageKey, localMerged),
        { [scopeKey]: sharedHours }
      );
      writePowerJson(sharedStorageKey, merged);
      setGoalsMap(merged);
      setGoalHoursInput(merged[scopeKey] ?? 50);
    });
    return () => {
      active = false;
    };
  }, [scopeKey]);

  const currentGoalHours = goalsMap[scopeKey] ?? 50;
  const marathon = useMemo(
    () => computeTeamFocusMarathon({ goalHours: currentGoalHours, completedMinutes }),
    [completedMinutes, currentGoalHours]
  );

  const handleSaveGoal = () => {
    const safeHours = Math.max(5, Math.min(500, Math.round(Number(goalHoursInput) || 50)));
    const latestLocal = readPowerJson<Record<string, number>>(sharedStorageKey, {});
    const next = mergeTeamGoalMap(goalsMap, latestLocal, { scopeKey, goalHours: safeHours });
    setGoalsMap(next);
    setGoalHoursInput(safeHours);
    writePowerJson(sharedStorageKey, next);
    void saveSharedTeamGoalHours(scopeKey, safeHours);
  };

  return (
    <section
      aria-label="Takım hedefi ve ortak odak maratonu"
      data-testid="team-focus-marathon-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Ortak Odak Maratonu · {teamName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Bireysel sıralama yok; hep birlikte bu haftaki ortak odak hedefimize ilerliyoruz.
          </p>
        </div>

        {canEditGoal && (
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="number"
              min={5}
              max={500}
              aria-label="Haftalık takım hedefi (saat)"
              value={goalHoursInput}
              onChange={(e) => setGoalHoursInput(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
            />
            <span className="text-slate-500 dark:text-slate-400">sa</span>
            <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleSaveGoal}>
              Hedef Kaydet
            </GlassActionButton>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs font-mono-tabular">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            Birlikte {marathon.completedHours} / {marathon.goalHours} saat odak
          </span>
          <span className="font-bold text-sky-700 dark:text-sky-300">
            %{marathon.progressPct}
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
          <div
            className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
            style={{ width: `${marathon.progressPct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {marathon.remainingHours > 0
            ? `Ortak hedefe ${marathon.remainingHours} saat kaldı.`
            : 'Tebrikler! Haftalık ortak odak maratonu tamamlandı.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {marathon.milestoneBadges.map((b) => (
          <span
            key={b.id}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              b.achieved
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200'
                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400'
            }`}
          >
            <Award className="h-3 w-3" aria-hidden="true" />
            {b.label}
          </span>
        ))}
      </div>
    </section>
  );
}
