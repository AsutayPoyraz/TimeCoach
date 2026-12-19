// src/components/ProfileSetupView.tsx
// A1 (1-12 + Mezun sınıf seçimi), B1 (minimum token bağlantı testi), B2 (API nasıl alınır rehberi),
// B3 (NVIDIA dinamik model seçimi & Önerilir rozeti), B4 (EVREN API desteği), B5 (Kurulum Sihirbazı).

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { QrInviteButton } from './ParentTeacherExpansionTools';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import type {
  AiModelOption,
  AiProviderName,
  ApiConnectionInfo,
  ParentLinkInvite,
  StudyBlock,
  TrialExamRecord,
  UserProfile,
} from '../types/timecoach';
import { AI_PROVIDER_CATALOG, GRADE_OPTIONS } from '../utils/aiCatalog';
import { maskEmailAddress } from '../utils/security';
import { formatTime24h } from '../utils/timeFormat';
import { KvkkRightsPanel } from './KvkkRightsPanel';
import { WebPushSettingsCard } from './AdvancedSuiteTools';
import { AccountSecurityCard } from './QualityEnhancements';
import { UiDensityPreferenceCard } from './SharedPack11Tools';
import { DataHygieneAndBackupCard } from './DataHygieneBackupCard';
import { RewardProgressWallet } from './RewardProgressWallet';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

interface ProfileSetupViewProps {
  profile: UserProfile;
  xpTotal?: number;
  authMode: 'supabase' | 'demo';
  isBusy: boolean;
  apiConnections: ApiConnectionInfo[];
  nvidiaModels: AiModelOption[];
  serverGeminiConfigured?: boolean;
  parentInvite: ParentLinkInvite | null;
  approvedParents: Array<{
    baglantiId: number;
    veliAdSoyad: string;
    veliEmail: string;
    olusturulmaTarihi: string;
  }>;
  onSaveProfileInfo: (updates: {
    adSoyad: string;
    sinifDuzeyi: string;
    hedefSinav: string;
    gunlukHedefDk: number;
    oturumSuresiDk: number;
    molaSuresiDk: number;
  }) => Promise<void>;
  onTestAiConnection: (
    provider: AiProviderName,
    rawApiKey: string,
    model?: string | null,
    useServerKey?: boolean
  ) => Promise<{ ok: boolean; message: string; detail?: string }>;
  onLoadNvidiaModels: (rawApiKey?: string | null) => Promise<AiModelOption[]>;
  onSaveAiConnection: (
    provider: AiProviderName,
    rawApiKey: string,
    seciliModel?: string | null
  ) => Promise<void>;
  onConnectServerGemini?: (seciliModel?: string | null) => Promise<void>;
  onUpdateAiModel: (baglantiId: number, seciliModel: string) => Promise<void>;
  onActivateAiConnection: (baglantiId: number) => Promise<void>;
  onRemoveAiConnection: (baglantiId: number) => Promise<void>;
  onOpenWizard: () => void;
  onGenerateParentCode: () => Promise<void>;
  onRevokeParentLink: (baglantiId: number) => Promise<void>;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onLogout: () => void;
  blocks?: StudyBlock[];
  trialExams?: TrialExamRecord[];
  onDeleteBlock?: (blockId: number) => Promise<void>;
  onDeleteTrialExam?: (examId: string) => void;
  onOpenSmartOnboarding?: () => void;
}

const PROVIDER_ORDER: AiProviderName[] = ['gemini', 'nvidia', 'groq', 'evren'];

export function ProfileSetupView({
  profile,
  xpTotal = 140,
  authMode,
  isBusy,
  apiConnections,
  nvidiaModels,
  serverGeminiConfigured,
  parentInvite,
  approvedParents,
  onSaveProfileInfo,
  onTestAiConnection,
  onLoadNvidiaModels,
  onSaveAiConnection,
  onConnectServerGemini,
  onUpdateAiModel,
  onActivateAiConnection,
  onRemoveAiConnection,
  onOpenWizard,
  onGenerateParentCode,
  onRevokeParentLink,
  onExportData,
  onDeleteAccount,
  onLogout,
  blocks = [],
  trialExams = [],
  onDeleteBlock,
  onDeleteTrialExam,
  onOpenSmartOnboarding,
}: ProfileSetupViewProps) {
  const [adSoyad, setAdSoyad] = useState(profile.adSoyad);
  const [sinifDuzeyi, setSinifDuzeyi] = useState(profile.sinifDuzeyi || '11. Sınıf');
  const [hedefSinav, setHedefSinav] = useState(profile.hedefSinav);
  const [gunlukHedefDk, setGunlukHedefDk] = useState(profile.gunlukHedefDk);
  const [oturumSuresiDk, setOturumSuresiDk] = useState(profile.oturumSuresiDk);
  const [molaSuresiDk, setMolaSuresiDk] = useState(profile.molaSuresiDk);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Çoklu AI Sağlayıcı formu (B1-B5)
  const [selectedProvider, setSelectedProvider] = useState<AiProviderName>('gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [selectedModel, setSelectedModel] = useState(AI_PROVIDER_CATALOG.gemini.defaultModel);
  const [aiKeyError, setAiKeyError] = useState<string | null>(null);
  const [showApiGuide, setShowApiGuide] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testOutcome, setTestOutcome] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);
  const [loadingNvidia, setLoadingNvidia] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const saveKeyLockRef = useRef(false);
  const saveProfileLockRef = useRef(false);
  const parentCodeLockRef = useRef(false);

  const providerGuide = AI_PROVIDER_CATALOG[selectedProvider];
  const currentModels =
    selectedProvider === 'nvidia' ? nvidiaModels : providerGuide.models;

  useEffect(() => {
    setSelectedModel(AI_PROVIDER_CATALOG[selectedProvider].defaultModel);
    setTestOutcome(null);
    setAiKeyError(null);
  }, [selectedProvider]);

  useEffect(() => {
    setAdSoyad(profile.adSoyad);
    setSinifDuzeyi(profile.sinifDuzeyi || '11. Sınıf');
    setHedefSinav(profile.hedefSinav);
    setGunlukHedefDk(profile.gunlukHedefDk);
    setOturumSuresiDk(profile.oturumSuresiDk);
    setMolaSuresiDk(profile.molaSuresiDk);
  }, [
    profile.id,
    profile.adSoyad,
    profile.sinifDuzeyi,
    profile.hedefSinav,
    profile.gunlukHedefDk,
    profile.oturumSuresiDk,
    profile.molaSuresiDk,
  ]);

  const handleTestKey = async () => {
    if (isTestingConnection || isSavingKey) return;
    setAiKeyError(null);
    const trimmed = apiKeyInput.trim();
    const canTestServer =
      selectedProvider === 'gemini' && Boolean(serverGeminiConfigured) && trimmed.length === 0;
    if (!canTestServer && trimmed.length < 8) {
      setTestOutcome({
        ok: false,
        message: 'Bağlantı başarısız, anahtarı kontrol edin ❌',
        detail: 'En az 8 karakterli bir API anahtarı girmelisin.',
      });
      return;
    }
    setIsTestingConnection(true);
    try {
      const res = await onTestAiConnection(
        selectedProvider,
        trimmed,
        selectedModel,
        canTestServer
      );
      setTestOutcome(res);
      if (res.ok && selectedProvider === 'nvidia') {
        setLoadingNvidia(true);
        try {
          await onLoadNvidiaModels(trimmed);
        } finally {
          setLoadingNvidia(false);
        }
      }
    } catch (err) {
      setTestOutcome({
        ok: false,
        message: 'Bağlantı testi başarısız oldu.',
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSaveAiKey = async (e: FormEvent) => {
    e.preventDefault();
    if (saveKeyLockRef.current || isSavingKey || isTestingConnection) return;
    setAiKeyError(null);
    const trimmed = apiKeyInput.trim();
    if (trimmed.length < 8) {
      setAiKeyError('Lütfen geçerli bir API anahtarı girin (en az 8 karakter).');
      return;
    }
    saveKeyLockRef.current = true;
    setIsSavingKey(true);
    try {
      // B1: Kaydetmeden hemen önce kısa ping testi ile durumu bildir
      setIsTestingConnection(true);
      const ping = await onTestAiConnection(selectedProvider, trimmed, selectedModel);
      setTestOutcome(ping);
      setIsTestingConnection(false);

      if (!ping.ok) {
        setAiKeyError(
          ping.detail ? `${ping.message} (${ping.detail})` : ping.message
        );
        return;
      }

      await onSaveAiConnection(selectedProvider, trimmed, selectedModel);
      if (selectedProvider === 'nvidia') {
        setLoadingNvidia(true);
        try {
          await onLoadNvidiaModels(trimmed);
        } finally {
          setLoadingNvidia(false);
        }
      }
      setApiKeyInput('');
    } catch (err) {
      setIsTestingConnection(false);
      setAiKeyError(err instanceof Error ? err.message : 'API bağlantısı kaydedilemedi.');
    } finally {
      saveKeyLockRef.current = false;
      setIsSavingKey(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saveProfileLockRef.current || isSavingProfile || isBusy) return;
    setValidationError(null);

    if (!adSoyad.trim()) {
      setValidationError('Ad Soyad alanı boş bırakılamaz.');
      return;
    }
    const dailyGoalNum = Number(gunlukHedefDk);
    if (!Number.isFinite(dailyGoalNum) || dailyGoalNum < 30 || dailyGoalNum > 480) {
      setValidationError('Günlük hedef süresi 30 ile 480 dakika arasında olmalıdır.');
      return;
    }
    const sessionLenNum = Number(oturumSuresiDk);
    if (!Number.isFinite(sessionLenNum) || sessionLenNum < 15 || sessionLenNum > 90) {
      setValidationError('Blok süresi 15 ile 90 dakika arasında olmalıdır.');
      return;
    }
    const breakLenNum = Number(molaSuresiDk);
    if (!Number.isFinite(breakLenNum) || breakLenNum < 5 || breakLenNum > 30) {
      setValidationError('Akıllı mola süresi 5 ile 30 dakika arasında olmalıdır.');
      return;
    }

    saveProfileLockRef.current = true;
    setIsSavingProfile(true);
    try {
      await onSaveProfileInfo({
        adSoyad: adSoyad.trim(),
        sinifDuzeyi,
        hedefSinav,
        gunlukHedefDk: Math.round(dailyGoalNum),
        oturumSuresiDk: Math.round(sessionLenNum),
        molaSuresiDk: Math.round(breakLenNum),
      });
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Profil bilgileri kaydedilemedi.');
    } finally {
      saveProfileLockRef.current = false;
      setIsSavingProfile(false);
    }
  };

  const handleGenerateParentCodeSafe = async () => {
    if (parentCodeLockRef.current || isGeneratingCode) return;
    parentCodeLockRef.current = true;
    setIsGeneratingCode(true);
    try {
      await onGenerateParentCode();
    } finally {
      parentCodeLockRef.current = false;
      setIsGeneratingCode(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-400">
            {profile.email}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Profil, AI Bağlantısı ve Günlük Hedefler
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {profile.rol === 'ogrenci' && onOpenSmartOnboarding && (
            <GlassActionButton
              type="button"
              variant="sky"
              size="md"
              data-testid="profile-smart-onboarding-btn"
              onClick={onOpenSmartOnboarding}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              60 Sn Akıllı Kurulum
            </GlassActionButton>
          )}
          <GlassActionButton
            type="button"
            variant="secondary"
            size="md"
            onClick={onLogout}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Çıkış Yap
          </GlassActionButton>
        </div>
      </div>

      {/* Bölüm 1: Çoklu AI Sağlayıcı Bağlantısı (B1-B5) */}
      <section
        aria-label="AI Sağlayıcı Bağlantısı"
        className="tc-glass-panel overflow-hidden rounded-2xl"
      >
        <div className="h-[2px] w-full bg-sky-500" />
        <div className="p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                AI Sağlayıcı Bağlantısı (Gemini · NVIDIA · Groq · EVREN)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Anahtarlar sunucuda şifrelenerek saklanır ve ekranda yalnızca son 4 karakteri gösterilir.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setShowApiGuide((v) => !v)}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                API Nasıl Alınır?
              </GlassActionButton>
              <GlassActionButton
                type="button"
                variant="sky"
                size="md"
                onClick={onOpenWizard}
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Kurulum Sihirbazını Aç
              </GlassActionButton>
            </div>
          </div>

          {/* B2 + B4: API Nasıl Alınır Rehberi */}
          {showApiGuide && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 text-xs text-slate-700 dark:border-sky-500/30 dark:bg-sky-950/20 dark:text-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {providerGuide.name} — Kısa Kurulum Rehberi
                </p>
                <a
                  href={providerGuide.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1 font-semibold text-sky-800 hover:underline dark:text-sky-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Resmi Portala Git
                </a>
              </div>
              <ol className="list-decimal list-inside space-y-1">
                {providerGuide.setupSteps.map((stepText) => (
                  <li key={stepText}>{stepText}</li>
                ))}
              </ol>
              <p className="text-slate-600 dark:text-slate-300">
                <strong className="font-semibold text-slate-800 dark:text-white">Anahtar Yeri:</strong>{' '}
                {providerGuide.whereToFindKey}
              </p>
              {providerGuide.ageOrAuthWarning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <span>{providerGuide.ageOrAuthWarning}</span>
                </div>
              )}
            </div>
          )}

          <form noValidate onSubmit={handleSaveAiKey} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="md:col-span-3">
                <label htmlFor="ai-provider-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sağlayıcı Seçimi
                </label>
                <select
                  id="ai-provider-select"
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value as AiProviderName)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                >
                  {PROVIDER_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {AI_PROVIDER_CATALOG[id].name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ai-model-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Model Seçimi
                  </label>
                  {selectedProvider === 'nvidia' && (
                    <GlassInteractiveButton
                      contentClassName="relative z-10 inline-flex items-center gap-1"
                      disabled={loadingNvidia}
                      onClick={async () => {
                        setAiKeyError(null);
                        setLoadingNvidia(true);
                        try {
                          await onLoadNvidiaModels(apiKeyInput.trim() || null);
                        } catch (err) {
                          setAiKeyError(
                            err instanceof Error ? err.message : 'NVIDIA modelleri yenilenemedi.'
                          );
                        } finally {
                          setLoadingNvidia(false);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded px-1.5 text-[11px] font-medium text-sky-800 hover:underline dark:text-sky-300"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      {loadingNvidia ? 'Yükleniyor...' : 'Modelleri Yenile'}
                    </GlassInteractiveButton>
                  )}
                </div>
                <select
                  id="ai-model-select"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
                >
                  {currentModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                      {m.recommended ? ' · Önerilir' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-5">
                <label htmlFor="ai-provider-key" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  API Anahtarı
                </label>
                <input
                  id="ai-provider-key"
                  type="password"
                  autoComplete="off"
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    setTestOutcome(null);
                  }}
                  placeholder={providerGuide.keyHint}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                />
              </div>
            </div>

            {selectedProvider === 'gemini' && selectedModel === 'gemini-3.5-flash-lite' && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Google API&apos;de metin sohbeti için aktif Flash Lite modeli <span className="font-mono-tabular font-semibold">gemini-3.5-flash-lite</span> olarak sunulur.
              </p>
            )}

            {selectedProvider === 'evren' && !showApiGuide && providerGuide.ageOrAuthWarning && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <span>{providerGuide.ageOrAuthWarning}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                disabled={isTestingConnection || isBusy || isSavingKey}
                onClick={handleTestKey}
              >
                {isTestingConnection && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isTestingConnection ? 'Test Ediliyor...' : 'Bağlantıyı Test Et (1 Token)'}
              </GlassActionButton>

              <GlassActionButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isBusy || isTestingConnection || isSavingKey}
              >
                {isSavingKey ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isSavingKey ? 'Kaydediliyor...' : 'Bağla ve Etkinleştir'}
              </GlassActionButton>

              {selectedProvider === 'gemini' && serverGeminiConfigured && onConnectServerGemini && (
                <GlassActionButton
                  type="button"
                  variant="sky"
                  size="md"
                  disabled={isBusy || isTestingConnection || isSavingKey}
                  onClick={() => void onConnectServerGemini(selectedModel)}
                >
                  Sistem Gemini Bağlantısını Kullan
                </GlassActionButton>
              )}
            </div>

            {testOutcome && (
              <div
                role="status"
                className={`rounded-lg border px-4 py-2.5 text-xs ${
                  testOutcome.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200'
                }`}
              >
                <p className="font-semibold">{testOutcome.message}</p>
                {testOutcome.detail && <p className="mt-0.5">{testOutcome.detail}</p>}
              </div>
            )}

            {aiKeyError && (
              <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                {aiKeyError}
              </p>
            )}
          </form>

          {apiConnections.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
              Henüz kayıtlı bir AI sağlayıcısı yok. Yerel kural tabanlı haftalık planlayıcı ve 100 hazır Koç cevabı anahtarsız çalışmaya devam eder.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
              {apiConnections.map((conn) => {
                const catalog = AI_PROVIDER_CATALOG[conn.saglayici];
                const connModels =
                  conn.saglayici === 'nvidia' ? nvidiaModels : catalog.models;
                return (
                  <div
                    key={conn.baglantiId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 dark:bg-[#07090d]"
                  >
                    <div>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{catalog.name}</span>
                      <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                        {conn.maskeliAnahtar}
                      </span>
                      {conn.aktifMi && (
                        <>
                          <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Aktif Sağlayıcı
                          </span>
                        </>
                      )}
                      {conn.requiresReconnect && (
                        <>
                          <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center text-xs font-semibold text-amber-700 dark:text-amber-300">
                            Anahtarı yeniden bağlayın
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`${catalog.name} seçili modeli`}
                        value={conn.seciliModel || catalog.defaultModel}
                        onChange={(e) => onUpdateAiModel(conn.baglantiId, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200"
                      >
                        {connModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                            {m.recommended ? ' (Önerilir)' : ''}
                          </option>
                        ))}
                      </select>

                      {!conn.aktifMi && (
                        <GlassActionButton
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={() => onActivateAiConnection(conn.baglantiId)}
                        >
                          Aktif Yap
                        </GlassActionButton>
                      )}
                      <GlassActionButton
                        type="button"
                        variant="danger"
                        size="md"
                        onClick={() => onRemoveAiConnection(conn.baglantiId)}
                      >
                        Kaldır
                      </GlassActionButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* XP ve Ödül Cüzdanım (yalnızca öğrenci rolü) */}
      {profile.rol === 'ogrenci' && (
        <RewardProgressWallet xpTotal={xpTotal} studentId={profile.id} />
      )}

      {/* Bölüm 2: Veli Bağlantı Kodu (yalnızca öğrenci rolü) */}
      {profile.rol === 'ogrenci' && (
        <section
          aria-label="Veli Bağlantı Kodu"
          className="tc-glass-panel rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Veli Bağlantı Kodu (Şifre Paylaşmadan)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Velin bağlandığında haftalık özetini görebilir ve istersen odak oturumu kapatma onaylarını yanıtlayabilir.
              </p>
            </div>
            <GlassActionButton
              type="button"
              variant="secondary"
              size="md"
              disabled={isGeneratingCode}
              onClick={() => void handleGenerateParentCodeSafe()}
            >
              {isGeneratingCode && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              6 Haneli Veli Kodu Üret (15 dk)
            </GlassActionButton>
          </div>

          {parentInvite && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-3 dark:border-sky-500/30 dark:bg-sky-950/25">
              <div>
                <p className="text-xs font-medium text-sky-900 dark:text-sky-300">Aktif Davet Kodu</p>
                <p className="mt-0.5 font-mono-tabular text-2xl font-bold tracking-widest text-sky-800 dark:text-sky-300">
                  {parentInvite.davetKodu}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <QrInviteButton kind="parent" code={parentInvite.davetKodu} label="QR Göster" />
                <p className="font-mono-tabular text-xs text-sky-900 dark:text-sky-200">
                  Son geçerlilik:{' '}
                  {formatTime24h(parentInvite.kodSonGecerlilik)}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Gizlilik Notu: Velin yalnızca haftalık çalışma bloklarının tamamlanma durumunu ve odak onaylarını görebilir. AI Koç sohbet mesajların paylaşılmaz.
            </span>
          </div>

          {approvedParents.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Bağlı Veliler</p>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                {approvedParents.map((p) => (
                  <div
                    key={p.baglantiId}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs dark:bg-[#07090d]"
                  >
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <span className="font-semibold text-slate-900 dark:text-white">{p.veliAdSoyad}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        ({maskEmailAddress(p.veliEmail)})
                      </span>
                    </div>
                    <GlassActionButton
                      variant="danger"
                      size="xs"
                      onClick={() => onRevokeParentLink(p.baglantiId)}
                    >
                      Bağlantıyı Kaldır
                    </GlassActionButton>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Bölüm 3: Öğrenci Profili ve Haftalık Program Formu */}
      <form noValidate onSubmit={handleSubmit} className="space-y-8">
        {validationError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
          >
            {validationError}
          </div>
        )}

        <section className="tc-glass-panel rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Öğrenci Bilgileri, Sınıf Seviyesi ve Günlük Hedef
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ad Soyad
              </label>
              <input
                id="profile-name"
                type="text"
                value={adSoyad}
                onChange={(e) => setAdSoyad(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>

            <div>
              <label htmlFor="profile-grade" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Sınıf Seviyesi (1–12 + Mezun)
              </label>
              <select
                id="profile-grade"
                value={sinifDuzeyi}
                onChange={(e) => setSinifDuzeyi(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              >
                {GRADE_OPTIONS.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-exam" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Hedef Sınav
              </label>
              <select
                id="profile-exam"
                value={hedefSinav}
                onChange={(e) => setHedefSinav(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              >
                <option value="YKS (TYT + AYT)">YKS (TYT + AYT)</option>
                <option value="LGS">LGS</option>
                <option value="TYT">TYT</option>
                <option value="AYT Sayısal">AYT Sayısal</option>
                <option value="AYT Eşit Ağırlık">AYT Eşit Ağırlık</option>
                <option value="Okul Yazılıları">Okul Yazılıları</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="profile-daily-goal" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Günlük Hedef (dakika)
              </label>
              <input
                id="profile-daily-goal"
                type="number"
                min={30}
                max={480}
                step={10}
                value={gunlukHedefDk}
                onChange={(e) => setGunlukHedefDk(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
            <div>
              <label htmlFor="profile-session-len" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Blok Süresi (varsayılan 50 dk)
              </label>
              <input
                id="profile-session-len"
                type="number"
                min={15}
                max={90}
                step={5}
                value={oturumSuresiDk}
                onChange={(e) => setOturumSuresiDk(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
            <div>
              <label htmlFor="profile-break-len" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Akıllı Mola Süresi (dakika)
              </label>
              <input
                id="profile-break-len"
                type="number"
                min={5}
                max={30}
                step={5}
                value={molaSuresiDk}
                onChange={(e) => setMolaSuresiDk(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-500"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-200/80 pt-4 dark:border-[#1f2633]">
            <GlassActionButton
              type="submit"
              variant="sky"
              size="lg"
              disabled={isBusy || isSavingProfile}
            >
              {(isBusy || isSavingProfile) && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isBusy || isSavingProfile ? 'Kaydediliyor...' : 'Bilgileri Kaydet'}
            </GlassActionButton>
          </div>
        </section>
      </form>

      {/* Görünüm Profili: Sade / Detaylı */}
      <UiDensityPreferenceCard userKey={profile.uid} />

      {/* Bildirim Tercihleri & Sessiz Saatler */}
      <WebPushSettingsCard authMode={authMode} />

      {/* Hesap Güvenliği & Oturumlar */}
      <AccountSecurityCard email={profile.email} authMode={authMode} />

      {/* Veri Sağlığı & Yedek Hatırlatıcısı */}
      <DataHygieneAndBackupCard
        userKey={profile.uid}
        blocks={blocks}
        exams={trialExams}
        onDeleteBlock={onDeleteBlock}
        onDeleteExam={onDeleteTrialExam}
        onExportBackup={onExportData}
      />

      {/* Bölüm 4: KVKK Aydınlatma, Veri Dışa Aktarımı ve Hesap Silme */}
      <KvkkRightsPanel
        profile={profile}
        authMode={authMode}
        isBusy={isBusy}
        onExportData={onExportData}
        onDeleteAccount={onDeleteAccount}
      />
    </div>
  );
}
