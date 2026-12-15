// src/components/ApiSetupWizardModal.tsx
// B2 + B3 + B4 + B5: 6 adımlı adım adım AI sağlayıcı kurulum sihirbazı,
// EVREN e-Devlet/18 yaş altı bilgilendirmesi, minimum token bağlantı testi ve gruplanmış model seçimi.

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  X,
} from 'lucide-react';
import type { AiModelOption, AiProviderName, ModelTier } from '../types/timecoach';
import { AI_PROVIDER_CATALOG, MODEL_TIER_DESCRIPTIONS } from '../utils/aiCatalog';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassPanelTransition,
} from './GlassMotionControls';

interface ApiSetupWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  nvidiaModels: AiModelOption[];
  isBusy: boolean;
  onTestConnection: (
    provider: AiProviderName,
    apiKey: string,
    model?: string | null
  ) => Promise<{ ok: boolean; message: string; detail?: string }>;
  onLoadNvidiaModels: (apiKey?: string | null) => Promise<AiModelOption[]>;
  onSaveConnection: (
    provider: AiProviderName,
    apiKey: string,
    model?: string | null
  ) => Promise<void>;
}

const PROVIDER_ORDER: AiProviderName[] = ['gemini', 'nvidia', 'groq', 'evren'];
const TIER_ORDER: ModelTier[] = ['recommended', 'balanced', 'fast'];

export function ApiSetupWizardModal({
  isOpen,
  onClose,
  nvidiaModels,
  isBusy,
  onTestConnection,
  onLoadNvidiaModels,
  onSaveConnection,
}: ApiSetupWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [provider, setProvider] = useState<AiProviderName>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(
    AI_PROVIDER_CATALOG.gemini.defaultModel
  );
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const guide = AI_PROVIDER_CATALOG[provider];
  const modelsForProvider = provider === 'nvidia' ? nvidiaModels : guide.models;

  useEffect(() => {
    setSelectedModel(AI_PROVIDER_CATALOG[provider].defaultModel);
    setTestResult(null);
    setSaveError(null);
  }, [provider]);

  useEffect(() => {
    if (!isOpen) return;
    setSaveError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRunTest = async () => {
    if (apiKey.trim().length < 8) {
      setTestResult({
        ok: false,
        message: 'Bağlantı başarısız, anahtarı kontrol edin ❌',
        detail: 'Lütfen en az 8 karakterli API anahtarı girin.',
      });
      return;
    }
    setTesting(true);
    setSaveError(null);
    try {
      const res = await onTestConnection(provider, apiKey.trim(), selectedModel);
      setTestResult(res);
      if (res.ok && provider === 'nvidia') {
        setLoadingModels(true);
        try {
          await onLoadNvidiaModels(apiKey.trim());
        } finally {
          setLoadingModels(false);
        }
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: 'Bağlantı başarısız, anahtarı kontrol edin ❌',
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleFinish = async () => {
    if (apiKey.trim().length < 8) {
      setStep(5);
      setTestResult({
        ok: false,
        message: 'Bağlantı başarısız, anahtarı kontrol edin ❌',
      });
      return;
    }
    setSaveError(null);
    try {
      await onSaveConnection(provider, apiKey.trim(), selectedModel);
      setApiKey('');
      setTestResult(null);
      setStep(1);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'API bağlantısı kaydedilemedi.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-xl"
      >
        <div className="h-[2px] w-full bg-sky-500" />
        {/* Başlık ve adım göstergesi */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#1f2633]">
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-sky-800 dark:text-sky-400">
              Adım {step} / 6 · API Bağlantı Sihirbazı
            </p>
            <h2
              id="wizard-title"
              className="mt-0.5 font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              Adım Adım AI Sağlayıcı Kurulumu
            </h2>
          </div>
          <GlassActionButton
            variant="secondary"
            iconOnly
            onClick={onClose}
            aria-label="Kurulum sihirbazını kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        {/* İlerleme çubuğu */}
        <div className="h-1 w-full bg-slate-100 dark:bg-[#1f2633]">
          <div
            className="h-full bg-sky-500 transition-all duration-300"
            style={{ width: `${Math.round((step / 6) * 100)}%` }}
          />
        </div>

        {/* İçerik alanı */}
        <div className="flex-1 overflow-y-auto p-6">
          <GlassPanelTransition key={step} className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  1. Hangi AI Sağlayıcıyı Bağlamak İstersin?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  TimeCoach AI kendi API anahtarınla çalışır. Anahtarın şifrelenerek saklanır; hiçbir anahtarın yoksa 100 hazır koç mesajını ve haftalık planlayıcıyı yine kullanabilirsin.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {PROVIDER_ORDER.map((id) => {
                  const item = AI_PROVIDER_CATALOG[id];
                  const active = provider === id;
                  return (
                    <GlassInteractiveButton
                      key={id}
                      isActive={active}
                      activeLayoutId="wizard-provider-pill"
                      activePillClassName="border border-sky-600 bg-sky-50/70 dark:border-sky-500/70 dark:bg-[#102538]"
                      contentClassName="relative z-10 w-full text-left"
                      onClick={() => setProvider(id)}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        active
                          ? 'border-sky-600 dark:border-sky-500/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d] dark:hover:border-[#2e384d]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </span>
                        {item.supportsVision && (
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Fotoğraf + PDF
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{item.keyHint}</p>
                      {item.ageOrAuthWarning && (
                        <p className="mt-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          e-Devlet doğrulaması gerekir (18 yaş altı için zor olabilir)
                        </p>
                      )}
                    </GlassInteractiveButton>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                2. {guide.name} Portalını Aç
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Resmi geliştirici sayfasını yeni sekmede açarak geliştirici hesabına giriş yapabilirsin.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Resmi Bağlantı</p>
                  <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {guide.portalUrl}
                  </p>
                </div>
                <a
                  href={guide.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-950 active:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 dark:focus-visible:ring-sky-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Siteye Git
                </a>
              </div>

              {guide.ageOrAuthWarning && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <p>{guide.ageOrAuthWarning}</p>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                3. Üyelik ve API Erişim Adımları
              </h3>
              <ol className="space-y-3">
                {guide.setupSteps.map((stepText, idx) => (
                  <li
                    key={stepText}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-800 font-mono-tabular text-xs font-semibold text-white">
                      {idx + 1}
                    </span>
                    <span className="pt-0.5">{stepText}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                4. API Anahtarını Nerede Bulacaksın?
              </h3>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-sky-950/25 dark:text-sky-100">
                <p className="font-semibold">Konum Tarifi</p>
                <p className="mt-1 text-xs">{guide.whereToFindKey}</p>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                İpucu: Anahtarı kopyaladıktan sonra gizli tut ve başkalarıyla paylaşma. TimeCoach AI anahtarı yalnızca şifreli olarak kendi hesabında saklar.
              </p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                5. Anahtarını Yapıştır ve Bağlantıyı Test Et
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Kaydetmeden önce arka planda minimum token (1–5 token) ile gerçek bağlantı testi yapılır.
              </p>

              <div>
                <label htmlFor="wizard-api-key" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {guide.name} API Anahtarı
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="wizard-api-key"
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder={guide.keyHint}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                  />
                  <GlassActionButton
                    variant="primary"
                    size="md"
                    disabled={testing}
                    onClick={handleRunTest}
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    {testing ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}
                  </GlassActionButton>
                </div>
              </div>

              {testResult && (
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-3 text-xs ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200'
                      : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200'
                  }`}
                >
                  <p className="font-semibold">{testResult.message}</p>
                  {testResult.detail && <p className="mt-1">{testResult.detail}</p>}
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    6. Model Seçimi ({guide.name})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    İhtiyacına göre bir model seç; daha sonra Ayarlar ekranından istediğin zaman değiştirebilirsin.
                  </p>
                </div>
                {provider === 'nvidia' && (
                  <GlassActionButton
                    variant="secondary"
                    size="xs"
                    disabled={loadingModels}
                    onClick={async () => {
                      setSaveError(null);
                      setLoadingModels(true);
                      try {
                        await onLoadNvidiaModels(apiKey.trim() || null);
                      } catch (err) {
                        setSaveError(
                          err instanceof Error ? err.message : 'NVIDIA modelleri yenilenemedi.'
                        );
                      } finally {
                        setLoadingModels(false);
                      }
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    {loadingModels ? 'Yenileniyor...' : 'NVIDIA Modellerini Yenile'}
                  </GlassActionButton>
                )}
              </div>

              {saveError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
                >
                  {saveError}
                </p>
              )}

              <div className="space-y-4">
                {TIER_ORDER.map((tier) => {
                  const groupModels = modelsForProvider.filter((m) => m.tier === tier);
                  if (groupModels.length === 0) return null;
                  const tierInfo = MODEL_TIER_DESCRIPTIONS[tier];
                  return (
                    <div key={tier} className="space-y-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">{tierInfo.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{tierInfo.description}</p>
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {groupModels.map((model) => {
                          const active = selectedModel === model.id;
                          return (
                            <GlassInteractiveButton
                              key={model.id}
                              isActive={active}
                              activeLayoutId="wizard-model-pill"
                              activePillClassName="border border-sky-600 bg-sky-50 dark:border-sky-500/70 dark:bg-[#102538]"
                              onClick={() => setSelectedModel(model.id)}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                                active
                                  ? 'border-sky-600 text-sky-950 dark:border-sky-500/70 dark:text-sky-300'
                                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300 dark:hover:border-[#2e384d]'
                              }`}
                            >
                              <span className="font-medium truncate">{model.label}</span>
                              {model.recommended && (
                                <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  Önerilir
                                </span>
                              )}
                            </GlassInteractiveButton>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
            </GlassPanelTransition>
        </div>

        {/* Alt gezinme */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-[#1f2633] dark:bg-[#0d1017]">
          <GlassActionButton
            variant="secondary"
            size="md"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5 | 6) : 1))}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Geri
          </GlassActionButton>

          {step < 6 ? (
            <GlassActionButton
              variant="sky"
              size="md"
              onClick={() => setStep((s) => (s < 6 ? ((s + 1) as 1 | 2 | 3 | 4 | 5 | 6) : 6))}
            >
              Devam Et
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </GlassActionButton>
          ) : (
            <GlassActionButton
              variant="emerald"
              size="md"
              disabled={isBusy}
              onClick={handleFinish}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isBusy ? 'Kaydediliyor...' : 'Kaydet ve Tamamla'}
            </GlassActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
