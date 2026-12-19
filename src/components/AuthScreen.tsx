// src/components/AuthScreen.tsx
// 2030 Eğitim Vizyonu giriş/kayıt ekranı: Koyu/Açık mod seçici, WCAG erişilebilirlik menüsü (Aa),
// Öğrenci / Veli / Öğretmen rol seçici, şifre görünürlüğü, şifre sıfırlama, Google Girişi ve
// 2B etkileşimli Pedagojik Mimari + Rol Paneli önizlemeleri.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, Users, X } from 'lucide-react';
import type { UserRole } from '../types/timecoach';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { GRADE_OPTIONS } from '../utils/aiCatalog';
import { KVKK_DISCLOSURE_ITEMS } from '../utils/security';
import { type VisionModuleId } from '../utils/visionPreview';
import { LandingInteractiveShowcase } from './LandingInteractiveShowcase';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
} from './GlassMotionControls';
import { BrandLogo } from './BrandLogo';
import { ThemeA11yControls } from './ThemeA11yControls';

const HEADER_MODULES: Array<{ id: VisionModuleId; label: string }> = [
  { id: 'planner', label: 'Kural Tabanlı Planlama' },
  { id: 'focus', label: 'Web Odak Takibi' },
  { id: 'coach', label: 'Empatik AI Koç' },
];

interface AuthScreenProps {
  onGoogleSignIn: (ctx: { rol: UserRole; sinifDuzeyi?: string }) => Promise<unknown> | void;
  onEmailSignIn: (
    email: string,
    password: string,
    ctx?: { rol: UserRole; sinifDuzeyi?: string }
  ) => Promise<unknown> | void;
  onEmailSignUp: (params: {
    email: string;
    password: string;
    adSoyad: string;
    rol: UserRole;
    sinifDuzeyi?: string;
    telefon?: string;
    kvkkAccepted: boolean;
  }) => Promise<unknown> | void;
  onPasswordReset?: (email: string) => Promise<boolean>;
  onClearError?: () => void;
  isBusy: boolean;
  errorMessage: string | null;
  statusMessage?: string | null;
}

const ROLE_OPTIONS: Array<{ id: UserRole; label: string; subtitle: string }> = [
  {
    id: 'ogrenci',
    label: 'Öğrenci Girişi',
    subtitle: 'Öğrenci AI Koç ve kişisel çalışma takvimi',
  },
  {
    id: 'veli',
    label: 'Veli Girişi',
    subtitle: '6 haneli davet koduyla mahremiyet korumalı ritim takibi',
  },
  {
    id: 'ogretmen',
    label: 'Öğretmen Girişi',
    subtitle: 'Sınıf grupları, ödev dağılımı ve rehberlik takibi',
  },
];

export function AuthScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onClearError,
  isBusy,
  errorMessage,
  statusMessage,
}: AuthScreenProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('ogrenci');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [sinifDuzeyi, setSinifDuzeyi] = useState('11. Sınıf');
  const [adSoyad, setAdSoyad] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [telefon, setTelefon] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showResetBox, setShowResetBox] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [showKvkkModal, setShowKvkkModal] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [forgotEmailError, setForgotEmailError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const { isDark } = useThemeA11y();
  const [activeModule, setActiveModule] = useState<VisionModuleId>('planner');

  useEffect(() => {
    if (!showKvkkModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowKvkkModal(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showKvkkModal]);

  const clearAuthMessages = () => {
    if (localError) setLocalError(null);
    if (forgotEmailError) setForgotEmailError(null);
    if (localSuccess) setLocalSuccess(null);
    if (errorMessage) onClearError?.();
  };

  const activeRoleMeta =
    ROLE_OPTIONS.find((r) => r.id === selectedRole) ?? ROLE_OPTIONS[0];
  const effectiveBusy = isBusy || localSubmitting;

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || effectiveBusy) return;
    setLocalError(null);
    setLocalSuccess(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }
    if (!password) {
      setLocalError('Lütfen şifre alanını doldurun.');
      return;
    }

    if (authTab === 'login') {
      submitLockRef.current = true;
      setLocalSubmitting(true);
      try {
        await Promise.resolve(
          onEmailSignIn(trimmedEmail, password, {
            rol: selectedRole,
            sinifDuzeyi: selectedRole === 'ogrenci' ? sinifDuzeyi : undefined,
          })
        );
      } finally {
        submitLockRef.current = false;
        setLocalSubmitting(false);
      }
      return;
    }

    if (!adSoyad.trim()) {
      setLocalError('Kayıt için Ad Soyad alanı zorunludur.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (!kvkkAccepted) {
      setLocalError('Kayıt işlemini tamamlamak için KVKK Aydınlatma Metni onayını işaretlemelisiniz.');
      return;
    }

    submitLockRef.current = true;
    setLocalSubmitting(true);
    try {
      await Promise.resolve(
        onEmailSignUp({
          email: trimmedEmail,
          password,
          adSoyad,
          rol: selectedRole,
          sinifDuzeyi: selectedRole === 'ogrenci' ? sinifDuzeyi : undefined,
          telefon: telefon.trim() || undefined,
          kvkkAccepted,
        })
      );
    } finally {
      submitLockRef.current = false;
      setLocalSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || effectiveBusy) return;
    setLocalError(null);
    setLocalSuccess(null);
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setLocalError('Şifre sıfırlama bağlantısı için geçerli bir e-posta adresi girin.');
      return;
    }
    if (!onPasswordReset) {
      setLocalError('Şifre sıfırlama şu anda kullanılamıyor.');
      return;
    }
    submitLockRef.current = true;
    setLocalSubmitting(true);
    try {
      const ok = await onPasswordReset(targetEmail);
      if (ok) {
        setShowResetBox(false);
        setLocalSuccess('Şifre sıfırlama bağlantısı e-posta adresine gönderildi.');
      }
    } finally {
      submitLockRef.current = false;
      setLocalSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (submitLockRef.current || effectiveBusy) return;
    submitLockRef.current = true;
    setLocalSubmitting(true);
    try {
      await Promise.resolve(
        onGoogleSignIn({
          rol: selectedRole,
          sinifDuzeyi: selectedRole === 'ogrenci' ? sinifDuzeyi : undefined,
        })
      );
    } finally {
      submitLockRef.current = false;
      setLocalSubmitting(false);
    }
  };

  const activeError = localError || errorMessage;
  const activeSuccess = localSuccess || statusMessage;

  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const inputClasses = isDark
    ? 'border-[#252d3d] bg-[#07090d] text-slate-100 placeholder:text-slate-500 focus:border-sky-500'
    : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-sky-600';

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDark
          ? 'tc-blueprint-grid-dark text-slate-100'
          : 'tc-blueprint-grid-light text-slate-900'
      }`}
    >
      {/* Üst Çubuk: Kullanıcı isteği doğrultusunda yalnızca marka + tema/erişilebilirlik kontrolleri */}
      <header className="tc-glass-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6 py-3.5">
          <div className="flex items-center shrink-0">
            <BrandLogo variant="responsive" size="md" />
          </div>

          <div className="hidden lg:block">
            <GlassSegmentedControl
              ariaLabel="Temel Özellik Modülleri"
              roleMode="tablist"
              size="sm"
              value={activeModule}
              onChange={(modId) => {
                setActiveModule(modId);
                const target = document.getElementById('pedagogical-preview');
                target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              options={HEADER_MODULES}
            />
          </div>

          <ThemeA11yControls />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8 sm:py-10 space-y-20 overflow-x-hidden">
        {/* BÖLÜM 1: HERO + GİRİŞ/KAYIT KARTI (Mobilde form üstte, masaüstünde sağda) */}
        <section aria-label="Giriş ve değer önerisi" className="grid w-full gap-10 lg:gap-12 lg:grid-cols-12 lg:items-start">
          {/* Sol (Mobilde alt): Değer önerisi */}
          <div className="order-last flex flex-col justify-center lg:order-first lg:col-span-6 lg:pt-4">
            <p
              className={`text-xs font-semibold tracking-wide ${
                isDark ? 'text-sky-400' : 'text-sky-800'
              }`}
            >
              Lise Öğrencileri, Veliler ve Öğretmenler İçin
            </p>
            <h1
              className={`mt-3 max-w-2xl text-balance font-display text-4xl font-bold tracking-tight sm:text-5xl leading-[1.12] ${headingText}`}
            >
              Gerçekçi ders programı, dikkati koruyan odak modu ve yargılamayan koçluk.
            </h1>
            <p className={`mt-5 max-w-xl text-base leading-relaxed ${bodyText}`}>
              Öğrenci olarak kendi AI anahtarını bağlayıp{' '}
              <strong className={headingText}>AI Koç</strong> ve{' '}
              <strong className={headingText}>AI Rehber</strong> ile takvimini yönet, veli olarak
              6 haneli davet koduyla çocuğunun haftalık ritmini takip et.
            </p>

            <div
              className={`mt-8 grid grid-cols-1 gap-5 border-t pt-8 md:grid-cols-3 ${
                isDark ? 'border-[#1f2633]' : 'border-slate-200'
              }`}
            >
              <article
                className={`rounded-xl border p-4 space-y-2 ${
                  isDark ? 'border-[#1f2633] bg-[#0d1017]' : 'border-slate-200 bg-white'
                }`}
              >
                <Users
                  className={`h-4 w-4 ${isDark ? 'text-sky-400' : 'text-sky-800'}`}
                  aria-hidden="true"
                />
                <h2 className={`font-display text-sm font-semibold ${headingText}`}>
                  Rol Bazlı Deneyim
                </h2>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Öğrenci, Veli ve Öğretmen hesapları kendi özel panellerine yönlendirilir.
                </p>
              </article>

              <article
                className={`rounded-xl border p-4 space-y-2 ${
                  isDark ? 'border-[#1f2633] bg-[#0d1017]' : 'border-slate-200 bg-white'
                }`}
              >
                <KeyRound
                  className={`h-4 w-4 ${isDark ? 'text-sky-400' : 'text-sky-800'}`}
                  aria-hidden="true"
                />
                <h2 className={`font-display text-sm font-semibold ${headingText}`}>
                  Kendi AI Anahtarın
                </h2>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Gemini, Groq, NVIDIA NIM veya EVREN anahtarını şifreli olarak bağlayabilirsin.
                </p>
              </article>

              <article
                className={`rounded-xl border p-4 space-y-2 ${
                  isDark ? 'border-[#1f2633] bg-[#0d1017]' : 'border-slate-200 bg-white'
                }`}
              >
                <Lock
                  className={`h-4 w-4 ${isDark ? 'text-sky-400' : 'text-sky-800'}`}
                  aria-hidden="true"
                />
                <h2 className={`font-display text-sm font-semibold ${headingText}`}>
                  Güvenli Veli Kodu
                </h2>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Şifre paylaşmadan 15 dakikalık kodla yalnızca özet ilerleme paylaşılır.
                </p>
              </article>
            </div>
          </div>

          {/* Sağ (Mobilde üst): Rol bazlı giriş/kayıt formu */}
          <div className="order-first lg:order-last lg:col-span-6">
            <div className="tc-glass-panel overflow-hidden rounded-2xl">
              <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
              <div className="p-5 sm:p-8">
                {/* 1. Rol seçici */}
                <GlassSegmentedControl
                  ariaLabel="Hesap rolü seçimi"
                  roleMode="tablist"
                  layout="grid-3"
                  size="sm"
                  value={selectedRole}
                  onChange={(roleId) => {
                    setSelectedRole(roleId);
                    clearAuthMessages();
                  }}
                  options={ROLE_OPTIONS.map((role) => ({
                    id: role.id,
                    label: role.label,
                  }))}
                />

                {/* Giriş / Kayıt sekmesi */}
                <div
                  className={`mt-5 flex flex-wrap items-center justify-between gap-3 border-b pb-3.5 ${
                    isDark ? 'border-slate-800' : 'border-slate-100'
                  }`}
                >
                  <div>
                    <h2 className={`font-display text-lg font-semibold ${headingText}`}>
                      {authTab === 'login' ? 'Hesabına Giriş Yap' : 'Yeni Hesap Oluştur'}
                    </h2>
                    <p className={`mt-0.5 text-xs ${mutedText}`}>{activeRoleMeta.subtitle}</p>
                  </div>

                  <GlassSegmentedControl
                    ariaLabel="Giriş veya kayıt seçimi"
                    roleMode="tablist"
                    size="xs"
                    value={authTab}
                    onChange={(tab) => {
                      setAuthTab(tab);
                      if (tab === 'register') setShowResetBox(false);
                      clearAuthMessages();
                    }}
                    options={[
                      { id: 'login', label: 'Giriş Yap' },
                      { id: 'register', label: 'Kayıt Ol' },
                    ]}
                  />
                </div>

                {activeError && (
                  <div
                    role="alert"
                    className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
                      isDark
                        ? 'border-red-900/70 bg-red-950/40 text-red-200'
                        : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {activeError}
                  </div>
                )}

                {activeSuccess && (
                  <div
                    role="status"
                    className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
                      isDark
                        ? 'border-emerald-900/70 bg-emerald-950/40 text-emerald-200'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {activeSuccess}
                  </div>
                )}

                {/* Şifre Sıfırlama inline kutusu */}
                {showResetBox ? (
                  <form noValidate onSubmit={handleForgotSubmit} className="mt-4 space-y-3.5">
                    <div>
                      <label htmlFor="reset-email" className={`block text-xs font-medium ${bodyText}`}>
                        Şifre Sıfırlama E-postası
                      </label>
                      <input
                        id="reset-email"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          clearAuthMessages();
                        }}
                        placeholder="ornek@okul.edu.tr"
                        className={`mt-1 w-full min-h-[40px] rounded-lg border px-3 py-2 text-sm focus:outline-none ${inputClasses}`}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <GlassActionButton
                        type="submit"
                        variant="primary"
                        size="lg"
                        className="flex-1"
                        disabled={effectiveBusy}
                      >
                        {effectiveBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                        {effectiveBusy ? 'Gönderiliyor...' : 'Sıfırlama Bağlantısı Gönder'}
                      </GlassActionButton>
                      <GlassActionButton
                        variant="secondary"
                        size="lg"
                        onClick={() => {
                          setShowResetBox(false);
                          clearAuthMessages();
                        }}
                      >
                        İptal
                      </GlassActionButton>
                    </div>
                  </form>
                ) : (
                  <form noValidate onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5">
                    {authTab === 'register' && (
                      <>
                        <div>
                          <label htmlFor="auth-name" className={`block text-xs font-medium ${bodyText}`}>
                            Ad Soyad
                          </label>
                          <input
                            id="auth-name"
                            type="text"
                            value={adSoyad}
                            onChange={(e) => {
                              setAdSoyad(e.target.value);
                              clearAuthMessages();
                            }}
                            placeholder="Örn: Deniz Yılmaz"
                            className={`mt-1 w-full min-h-[40px] rounded-lg border px-3 py-2 text-sm focus:outline-none ${inputClasses}`}
                          />
                        </div>

                        {selectedRole === 'ogrenci' && (
                          <div>
                            <label htmlFor="auth-grade" className={`block text-xs font-medium ${bodyText}`}>
                              Sınıf Seviyesi
                            </label>
                            <select
                              id="auth-grade"
                              value={sinifDuzeyi}
                              onChange={(e) => {
                                setSinifDuzeyi(e.target.value);
                                clearAuthMessages();
                              }}
                              className={`mt-1 w-full min-h-[40px] rounded-lg border px-3 py-2 text-sm focus:outline-none ${inputClasses}`}
                            >
                              {GRADE_OPTIONS.map((grade) => (
                                <option key={grade} value={grade}>
                                  {grade}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </>
                    )}

                    <div>
                      <label htmlFor="auth-email" className={`block text-xs font-medium ${bodyText}`}>
                        E-posta Adresi
                      </label>
                      <input
                        ref={emailInputRef}
                        id="auth-email"
                        type="email"
                        value={email}
                        aria-invalid={Boolean(forgotEmailError)}
                        aria-describedby={forgotEmailError ? 'auth-email-forgot-error' : undefined}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearAuthMessages();
                        }}
                        placeholder="ornek@okul.edu.tr"
                        className={`mt-1 w-full min-h-[40px] rounded-lg border px-3 py-2 text-sm focus:outline-none ${inputClasses} ${
                          forgotEmailError
                            ? 'border-red-500 focus:border-red-500 dark:border-red-500 dark:focus:border-red-400'
                            : ''
                        }`}
                      />
                      {forgotEmailError && (
                        <p
                          id="auth-email-forgot-error"
                          role="alert"
                          className={`mt-1.5 text-xs font-medium ${
                            isDark ? 'text-red-300' : 'text-red-700'
                          }`}
                        >
                          {forgotEmailError}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="auth-password" className={`block text-xs font-medium ${bodyText}`}>
                          Şifre
                        </label>
                        {authTab === 'login' && onPasswordReset && (
                          <GlassInteractiveButton
                            contentClassName="relative z-10 inline-flex items-center"
                            onClick={() => {
                              setForgotEmailError(null);
                              setResetEmail(email.trim());
                              setShowResetBox(true);
                              clearAuthMessages();
                            }}
                            className={`min-h-[40px] rounded px-1.5 text-xs font-medium hover:underline ${
                              isDark ? 'text-sky-400' : 'text-sky-800'
                            }`}
                          >
                            Şifremi Unuttum
                          </GlassInteractiveButton>
                        )}
                      </div>
                      <div className="relative mt-1">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearAuthMessages();
                          }}
                          placeholder="En az 6 karakter"
                          className={`w-full min-h-[40px] rounded-lg border px-3 py-2 pr-12 text-sm focus:outline-none ${inputClasses}`}
                        />
                        <GlassInteractiveButton
                          hoverY={0}
                          contentClassName="relative z-10 flex items-center justify-center"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          className={`!absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center rounded-r-lg px-3 ${mutedText}`}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </GlassInteractiveButton>
                      </div>
                    </div>

                    {authTab === 'register' && (
                      <>
                        <div>
                          <label htmlFor="auth-phone" className={`block text-xs font-medium ${bodyText}`}>
                            Telefon Numarası (Opsiyonel)
                          </label>
                          <input
                            id="auth-phone"
                            type="tel"
                            value={telefon}
                            onChange={(e) => {
                              setTelefon(e.target.value);
                              clearAuthMessages();
                            }}
                            placeholder="05XX XXX XX XX (isteğe bağlı)"
                            className={`mt-1 w-full min-h-[40px] rounded-lg border px-3 py-2 text-sm focus:outline-none ${inputClasses}`}
                          />
                        </div>

                        <div
                          className={`rounded-lg border p-3 ${
                            isDark
                              ? 'border-[#252d3d] bg-[#07090d]'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              id="auth-kvkk-consent"
                              type="checkbox"
                              checked={kvkkAccepted}
                              onChange={(e) => {
                                setKvkkAccepted(e.target.checked);
                                clearAuthMessages();
                              }}
                              className="mt-0.5 h-5 w-5 rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                            />
                            <label
                              htmlFor="auth-kvkk-consent"
                              className={`text-xs leading-relaxed ${bodyText}`}
                            >
                              6698 sayılı KVKK kapsamında kişisel verilerimin çalışma planlama,
                              odak takibi ve rol bazlı paylaşım sınırları dahilinde işlenmesini
                              onaylıyorum.{' '}
                              <GlassInteractiveButton
                                contentClassName="relative z-10 inline-flex items-center"
                                onClick={() => setShowKvkkModal(true)}
                                className={`inline-flex min-h-[40px] items-center rounded px-1 font-semibold underline underline-offset-2 ${
                                  isDark ? 'text-sky-300' : 'text-sky-800'
                                }`}
                              >
                                Aydınlatma Metnini Oku
                              </GlassInteractiveButton>
                            </label>
                          </div>
                        </div>
                      </>
                    )}

                    <GlassActionButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      disabled={effectiveBusy}
                    >
                      {effectiveBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      {effectiveBusy
                        ? 'İşlem yapılıyor...'
                        : authTab === 'login'
                        ? 'E-posta ile Giriş Yap'
                        : 'Kayıt Ol ve Başla'}
                    </GlassActionButton>
                  </form>
                )}

                <div className="my-4 flex items-center gap-3">
                  <div className={`h-px flex-1 ${isDark ? 'bg-[#1f2633]' : 'bg-slate-200'}`} />
                  <span className={`text-xs ${mutedText}`}>veya</span>
                  <div className={`h-px flex-1 ${isDark ? 'bg-[#1f2633]' : 'bg-slate-200'}`} />
                </div>

                <GlassActionButton
                  variant="secondary"
                  size="lg"
                  fullWidth
                  disabled={effectiveBusy}
                  onClick={() => void handleGoogleClick()}
                >
                  Google ile Giriş Yap
                </GlassActionButton>

                <div className={`mt-4 rounded-xl border p-3 ${isDark ? 'border-[#1f2633] bg-[#07090d]' : 'border-slate-200 bg-slate-50/80'}`}>
                  <p className={`mb-2 text-[11px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Hızlı Demo Girişi (şifre gerekmez)
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void onEmailSignIn('ogrenci@test.com', '123456', { rol: 'ogrenci', sinifDuzeyi })}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'border-[#252d3d] bg-[#0d1118] text-sky-300 hover:border-sky-500/60'
                          : 'border-slate-300 bg-white text-sky-800 hover:border-sky-500'
                      }`}
                    >
                      Öğrenci Demo
                    </button>
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void onEmailSignIn('veli@test.com', '123456', { rol: 'veli' })}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'border-[#252d3d] bg-[#0d1118] text-emerald-300 hover:border-emerald-500/60'
                          : 'border-slate-300 bg-white text-emerald-800 hover:border-emerald-500'
                      }`}
                    >
                      Veli Demo
                    </button>
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void onEmailSignIn('ogretmen@test.com', '123456', { rol: 'ogretmen' })}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'border-[#252d3d] bg-[#0d1118] text-amber-300 hover:border-amber-500/60'
                          : 'border-slate-300 bg-white text-amber-800 hover:border-amber-500'
                      }`}
                    >
                      Öğretmen Demo
                    </button>
                  </div>
                </div>

                <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] leading-relaxed ${mutedText}`}>
                  <p>
                    E-posta ve Google ile giriş güvenli oturum doğrulamasıyla işlenir; AI anahtarları sunucuda şifrelenir.
                  </p>
                  <GlassInteractiveButton
                    contentClassName="relative z-10 inline-flex items-center"
                    onClick={() => setShowKvkkModal(true)}
                    className={`inline-flex min-h-[40px] items-center rounded px-1 font-semibold underline underline-offset-2 shrink-0 ${
                      isDark ? 'text-sky-300' : 'text-sky-800'
                    }`}
                  >
                    KVKK ve Gizlilik İlkeleri
                  </GlassInteractiveButton>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BÖLÜM 2 & 3: PEDAGOJİK MİMARİ 2B ETKİLEŞİMLİ ÖNİZLEME + ROL PANELİ GEÇİŞİ */}
        <LandingInteractiveShowcase
          isDark={isDark}
          activeModule={activeModule}
          onChangeModule={setActiveModule}
        />
      </main>

      {showKvkkModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="kvkk-modal-title"
          onClick={() => setShowKvkkModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tc-glass-panel max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 space-y-4 shadow-xl ${
              isDark ? 'text-slate-100' : 'text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`h-5 w-5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}
                  aria-hidden="true"
                />
                <h2 id="kvkk-modal-title" className="font-display text-lg font-bold">
                  TimeCoach AI · KVKK Aydınlatma Metni
                </h2>
              </div>
              <GlassActionButton
                variant="secondary"
                iconOnly
                onClick={() => setShowKvkkModal(false)}
                aria-label="KVKK Aydınlatma Metnini Kapat"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassActionButton>
            </div>

            <div className="space-y-3">
              {KVKK_DISCLOSURE_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className={`rounded-xl border p-3.5 space-y-1 ${
                    isDark
                      ? 'border-[#1f2633] bg-[#07090d]'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <h3 className="text-xs font-semibold">{item.title}</h3>
                  <p className={`text-xs leading-relaxed ${bodyText}`}>{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {authTab === 'register' && !kvkkAccepted && (
                <GlassActionButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setKvkkAccepted(true);
                    setShowKvkkModal(false);
                  }}
                >
                  Okudum ve Onaylıyorum
                </GlassActionButton>
              )}
              <GlassActionButton
                variant="secondary"
                size="md"
                onClick={() => setShowKvkkModal(false)}
              >
                Kapat
              </GlassActionButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
