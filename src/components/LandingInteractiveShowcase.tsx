// src/components/LandingInteractiveShowcase.tsx
// 2030 Eğitim Vizyonu Arayüzü:
// 1) Pedagojik Mimari 2B Etkileşimli Önizleme (Kural Tabanlı Planlama, Web Odak Takibi, Empatik AI Koç)
// 2) Öğrenci – Veli – Öğretmen Arası Akıcı 2B Panel Geçişi + Sessiz Alt Bilgi

import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  calculateRuleSchedulePreview,
  EMPATHETIC_COACH_SCENARIOS,
  ROLE_SHOWCASE_DATA,
  type ShowcaseRoleId,
  type VisionModuleId,
} from '../utils/visionPreview';

interface LandingInteractiveShowcaseProps {
  isDark: boolean;
  activeModule?: VisionModuleId;
  onChangeModule?: (moduleId: VisionModuleId) => void;
}

const MODULE_TABS: Array<{ id: VisionModuleId; label: string }> = [
  { id: 'planner', label: '01. Kural Tabanlı Planlama' },
  { id: 'focus', label: '02. Web Odak Takibi' },
  { id: 'coach', label: '03. Empatik AI Koç' },
];

const ROLE_TABS: Array<{ id: ShowcaseRoleId; label: string }> = [
  { id: 'ogrenci', label: 'Öğrenci Paneli' },
  { id: 'veli', label: 'Veli Özet Görünümü' },
  { id: 'ogretmen', label: 'Öğretmen Sınıf Ritmi' },
];

export function LandingInteractiveShowcase({
  isDark,
  activeModule: controlledModule,
  onChangeModule,
}: LandingInteractiveShowcaseProps) {
  const [internalModule, setInternalModule] = useState<VisionModuleId>('planner');
  const activeModule = controlledModule ?? internalModule;
  const setActiveModule = (id: VisionModuleId) => {
    setInternalModule(id);
    onChangeModule?.(id);
  };

  // 01. Kural Tabanlı Planlama durumları
  const [energyPct, setEnergyPct] = useState(70);
  const [loadPct, setLoadPct] = useState(50);
  const schedule = calculateRuleSchedulePreview(energyPct, loadPct);

  // 02. Web Odak Takibi mini sayaç durumları
  const [focusPresetMin, setFocusPresetMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [shieldEnabled, setShieldEnabled] = useState(true);

  useEffect(() => {
    if (!isTimerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerRunning]);

  const selectPresetMinutes = (mins: number) => {
    setIsTimerRunning(false);
    setFocusPresetMin(mins);
    setSecondsLeft(mins * 60);
  };

  const resetFocusTimer = () => {
    setIsTimerRunning(false);
    setSecondsLeft(focusPresetMin * 60);
  };

  const formattedClock = `${Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, '0')}:${(secondsLeft % 60).toString().padStart(2, '0')}`;

  // 03. Empatik AI Koç senaryo seçimi
  const [scenarioId, setScenarioId] = useState(EMPATHETIC_COACH_SCENARIOS[0].id);
  const activeScenario =
    EMPATHETIC_COACH_SCENARIOS.find((s) => s.id === scenarioId) ?? EMPATHETIC_COACH_SCENARIOS[0];

  // Bölüm 3: Rol bazlı panel geçişi
  const [showcaseRole, setShowcaseRole] = useState<ShowcaseRoleId>('ogrenci');
  const activeRoleData = ROLE_SHOWCASE_DATA[showcaseRole];

  const cardSurface = isDark
    ? 'border-[#1f2633] bg-[#0d1017] text-slate-100'
    : 'border-slate-200 bg-white text-slate-900';

  const innerSurface = isDark
    ? 'border-[#1f2633] bg-[#11161f] text-slate-100'
    : 'border-slate-200 bg-slate-50 text-slate-900';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const kickerText = isDark ? 'text-sky-400' : 'text-sky-800';

  return (
    <div className="space-y-16">
      {/* BÖLÜM 2: PEDAGOJİK MİMARİ • 2B ETKİLEŞİMLİ ÖNİZLEME */}
      <section
        id="pedagogical-preview"
        aria-label="Pedagojik Mimari 2B Etkileşimli Önizleme"
        className="space-y-8 scroll-mt-24"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="lg:max-w-lg">
            <p className={`text-xs font-medium tracking-wide ${kickerText}`}>
              Pedagojik Mimari · 2B Etkileşimli Önizleme
            </p>
            <h2
              className={`mt-2 text-balance font-display text-2xl font-bold tracking-tight sm:text-3xl ${headingText}`}
            >
              Baskı kurmayan, bilişsel ritmi koruyan üç temel modül.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Özellik Modülü Seçimi"
            className={`inline-flex flex-wrap lg:flex-nowrap gap-1 rounded-xl border p-1 shrink-0 ${
              isDark ? 'border-[#1f2633] bg-[#0a0d12]' : 'border-slate-200 bg-slate-100'
            }`}
          >
            {MODULE_TABS.map((tab) => {
              const active = activeModule === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveModule(tab.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                    active
                      ? 'bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                      : isDark
                      ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modül 01: Kural Tabanlı Planlama */}
        {activeModule === 'planner' && (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between gap-6 ${cardSurface}`}>
              <div>
                <p className={`text-xs font-semibold ${kickerText}`}>
                  Kural Tabanlı Planlama Motoru
                </p>
                <h3 className={`mt-2 font-display text-xl font-bold tracking-tight ${headingText}`}>
                  Enerji ve yoğunluğa göre kendini dengeleyen akıllı program.
                </h3>
                <p className={`mt-2.5 text-sm leading-relaxed ${mutedText}`}>
                  Zihinsel enerji seviyen ve sınav/ödev yoğunluğun değiştikçe odak blokları ile zorunlu dinlenme tamponları gerçekçi sınırlarda yeniden hesaplanır.
                </p>
              </div>

              <div className="space-y-5">
                <div className={`rounded-lg border p-4 ${innerSurface}`}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <label htmlFor="vision-energy-slider">Zihinsel Enerji Seviyesi</label>
                    <span className={`font-mono-tabular ${kickerText}`}>%{energyPct}</span>
                  </div>
                  <input
                    id="vision-energy-slider"
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={energyPct}
                    onChange={(e) => setEnergyPct(Number(e.target.value))}
                    className="mt-3 w-full accent-sky-500 cursor-pointer"
                  />
                  <div className={`mt-1.5 flex justify-between text-[11px] font-mono-tabular ${mutedText}`}>
                    <span>%20 Düşük</span>
                    <span>%60 Dengeli</span>
                    <span>%100 Yüksek</span>
                  </div>
                </div>

                <div className={`rounded-lg border p-4 ${innerSurface}`}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <label htmlFor="vision-load-slider">Sınav / Ödev Yoğunluğu</label>
                    <span className={`font-mono-tabular ${kickerText}`}>%{loadPct}</span>
                  </div>
                  <input
                    id="vision-load-slider"
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={loadPct}
                    onChange={(e) => setLoadPct(Number(e.target.value))}
                    className="mt-3 w-full accent-sky-500 cursor-pointer"
                  />
                  <div className={`mt-1.5 flex justify-between text-[11px] font-mono-tabular ${mutedText}`}>
                    <span>%20 Hafif</span>
                    <span>%60 Normal</span>
                    <span>%100 Sınav Haftası</span>
                  </div>
                </div>
              </div>
            </div>

            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-7 flex flex-col gap-6 ${cardSurface}`}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4 border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className={`font-display text-base font-semibold ${headingText}`}>
                    Bugünün Akıllı 2B Zaman Çizelgesi
                  </h4>
                  <p className={`mt-1 text-xs font-mono-tabular ${mutedText}`}>
                    {schedule.ruleSummary}
                  </p>
                </div>
                <span className={`text-xs font-semibold ${kickerText}`}>
                  {schedule.badgeLabel}
                </span>
              </div>

              <div className="space-y-3 my-auto">
                {schedule.items.map((item) => (
                  <div
                    key={item.time + item.title}
                    className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border px-4 py-3.5 ${
                      item.isBreak
                        ? isDark
                          ? 'border-emerald-900/60 bg-emerald-950/25'
                          : 'border-emerald-200 bg-emerald-50/70'
                        : innerSurface
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold font-mono-tabular shrink-0 ${
                          isDark
                            ? 'border-sky-500/30 bg-sky-950/50 text-sky-300'
                            : 'border-sky-200 bg-sky-50 text-sky-800'
                        }`}
                      >
                        {item.timeRange}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold ${headingText}`}>{item.title}</p>
                        <p className={`text-xs ${mutedText}`}>{item.subtitle}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold font-mono-tabular shrink-0 ${kickerText}`}>
                      {item.durationLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Modül 02: Web Odak Takibi */}
        {activeModule === 'focus' && (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between gap-6 ${cardSurface}`}>
              <div>
                <p className={`text-xs font-semibold ${kickerText}`}>
                  Web Odak Takibi & Nazik Sınırlar
                </p>
                <h3 className={`mt-2 font-display text-xl font-bold tracking-tight ${headingText}`}>
                  Cezalandırmayan, dikkati nazikçe geri çağıran odak kalkanı.
                </h3>
                <p className={`mt-2.5 text-sm leading-relaxed ${mutedText}`}>
                  Çalışma oturumu sırasında dikkat dağıtıcı sekmeler açıldığında ekranı kilitlemek yerine nazik bir hatırlatıcı sunar ve günlük odak hedefine katkıyı kaydeder.
                </p>
              </div>

              <div className={`rounded-lg border p-4 flex items-center justify-between gap-4 ${innerSurface}`}>
                <div className="flex items-start gap-3">
                  <ShieldCheck className={`h-5 w-5 mt-0.5 shrink-0 ${kickerText}`} aria-hidden="true" />
                  <div>
                    <p className={`text-sm font-semibold ${headingText}`}>
                      Dikkat Dağıtıcı Site Kalkanı
                    </p>
                    <p className={`mt-0.5 text-xs ${mutedText}`}>
                      Sosyal medya & video akışı nazik uyarı modunda
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShieldEnabled((prev) => !prev)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                    shieldEnabled
                      ? 'bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                      : isDark
                      ? 'border border-slate-700 text-slate-300'
                      : 'border border-slate-300 text-slate-700'
                  }`}
                >
                  {shieldEnabled ? 'Aktif' : 'Kapalı'}
                </button>
              </div>
            </div>

            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-7 flex flex-col justify-between gap-6 ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 border-slate-200 dark:border-slate-800">
                <div>
                  <p className={`text-xs font-semibold ${kickerText}`}>Aktif Oturum Önizleme</p>
                  <h4 className={`mt-1 font-display text-base font-semibold ${headingText}`}>
                    AYT Matematik — Türev Uygulamaları
                  </h4>
                </div>
                <span className={`text-xs font-semibold ${mutedText}`}>
                  {isTimerRunning ? 'Odak Sürüyor' : 'Hazır'}
                </span>
              </div>

              <div className="flex flex-col items-center justify-center py-4 text-center">
                <p className={`font-mono-tabular text-5xl font-bold tracking-tight sm:text-6xl ${headingText}`}>
                  {formattedClock}
                </p>
                <p className={`mt-2 text-xs font-mono-tabular ${mutedText}`}>
                  Günlük Hedef: 85 / 120 dk
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4 border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  {[15, 25, 45].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => selectPresetMinutes(mins)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                        focusPresetMin === mins
                          ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                          : isDark
                          ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {mins} dk
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTimerRunning((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 transition-colors whitespace-nowrap min-h-[40px]"
                  >
                    {isTimerRunning ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Duraklat
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Başlat
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={resetFocusTimer}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      isDark
                        ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Sıfırla
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modül 03: Empatik AI Koç */}
        {activeModule === 'coach' && (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between gap-5 ${cardSurface}`}>
              <div>
                <p className={`text-xs font-semibold ${kickerText}`}>
                  Yargılamayan Empatik AI Koç
                </p>
                <h3 className={`mt-2 font-display text-xl font-bold tracking-tight ${headingText}`}>
                  Suçluluk duygusu yerine uygulanabilir mikro adımlar.
                </h3>
                <p className={`mt-2.5 text-sm leading-relaxed ${mutedText}`}>
                  Farklı öğrenci durumlarına göre yargılamayan, yapıcı AI koç yanıtlarını kendi seçtiğin model sağlayıcısıyla veya 100 hazır rehberlik sorusuyla deneyimle.
                </p>
              </div>

              <div className="space-y-2">
                {EMPATHETIC_COACH_SCENARIOS.map((sc) => {
                  const active = sc.id === activeScenario.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setScenarioId(sc.id)}
                      className={`w-full rounded-lg border px-4 py-2.5 text-left text-xs font-semibold transition-colors min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                        active
                          ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                          : isDark
                          ? 'border-[#1f2633] bg-[#11161f] text-slate-300 hover:border-slate-600'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`rounded-xl border p-6 sm:p-7 lg:col-span-7 flex flex-col justify-between gap-5 ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4 border-slate-200 dark:border-slate-800">
                <h4 className={`font-display text-base font-semibold ${headingText}`}>
                  Yargılamayan Koçluk Diyaloğu
                </h4>
                <span className={`text-xs font-semibold ${kickerText}`}>
                  {activeScenario.toneLabel}
                </span>
              </div>

              <div className="space-y-4">
                <div className={`rounded-lg border p-4 ${innerSurface}`}>
                  <p className={`text-xs font-semibold ${mutedText}`}>Öğrenci</p>
                  <p className={`mt-1 text-sm leading-relaxed ${headingText}`}>
                    {activeScenario.studentQuote}
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 ${
                    isDark
                      ? 'border-sky-900/70 bg-sky-950/30'
                      : 'border-sky-200 bg-sky-50/70'
                  }`}
                >
                  <p className={`text-xs font-semibold ${kickerText}`}>TimeCoach AI Koç</p>
                  <p className={`mt-1.5 text-sm leading-relaxed ${headingText}`}>
                    {activeScenario.coachReply}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* BÖLÜM 3: ÖĞRENCİ – VELİ – ÖĞRETMEN ARASI AKICI 2B PANEL GEÇİŞİ */}
      <section aria-label="Rol Bazlı Akıcı Panel Geçişi" className="space-y-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="lg:max-w-lg">
            <p className={`text-xs font-medium tracking-wide ${kickerText}`}>
              Öğrenci – Veli – Öğretmen Arası Akıcı 2B Panel Geçişi
            </p>
            <h2
              className={`mt-2 text-balance font-display text-2xl font-bold tracking-tight sm:text-3xl ${headingText}`}
            >
              Aynı öğrencinin haftalık verisi, üç rolde mahremiyet sınırlarıyla.
            </h2>
            <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
              Tek tıkla 3 rolün panel görünümü arasında geçiş yaparak hangi verinin kimle paylaşıldığını gör.
            </p>
          </div>

          <div
            role="group"
            aria-label="Rol önizleme seçici"
            className={`inline-flex flex-wrap lg:flex-nowrap gap-1 rounded-xl border p-1 shrink-0 ${
              isDark ? 'border-[#1f2633] bg-[#0a0d12]' : 'border-slate-200 bg-slate-100'
            }`}
          >
            {ROLE_TABS.map((role) => {
              const active = showcaseRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setShowcaseRole(role.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                    active
                      ? 'bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
                      : isDark
                      ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {role.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {activeRoleData.cards.map((card) => (
            <article key={card.title} className={`rounded-xl border p-6 space-y-3 ${cardSurface}`}>
              <p className={`text-xs font-semibold ${kickerText}`}>{card.kicker}</p>
              <h3 className={`font-display text-lg font-bold tracking-tight ${headingText}`}>
                {card.title}
              </h3>
              <p className={`font-mono-tabular text-sm font-semibold ${headingText}`}>
                {card.metric}
              </p>
              <p className={`text-xs leading-relaxed ${mutedText}`}>{card.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ALT BİLGİ */}
      <footer
        className={`flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-xs ${
          isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={`font-semibold ${headingText}`}>TimeCoach AI</span>
          <span aria-hidden="true">·</span>
          <span>Gerçekçi Planlama & Empatik Öğrenme Koçu</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>BYOK Şifreli Anahtar Mimarisi</span>
          <span aria-hidden="true">·</span>
          <span>Erişilebilir 2B Arayüz</span>
        </div>
      </footer>
    </div>
  );
}
