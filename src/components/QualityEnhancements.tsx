// src/components/QualityEnhancements.tsx
// Modüler kalite ve koçluk geliştirme bileşenleri:
// - AccountSecurityCard: Şifre değiştirme ve diğer oturumlardan çıkış (Hesap Güvenliği)
// - ExamRemedialPlanCard: Deneme sonrası 3 günlük hafif telafi önerisi
// - BurnoutEarlyWarningCard: Tükenmişlik / aşırı yüklenme erken uyarısı (öğrenci & veli)
// - printParentMeetingOnePager: Öğretmen için tek sayfalık yazdırılabilir veli toplantısı özeti
// - compressMistakeImageFile: Yanlış kutusu soru görsellerini istemci içinde sıkıştırma

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  HeartHandshake,
  KeyRound,
  LogOut,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { FocusSession, StudyBlock, TrialExamRecord } from '../types/timecoach';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  analyzeBurnoutSignals,
  buildExamRemedialPlan,
  buildParentMeetingOnePagerHtml,
  type RemedialPlanSlot,
} from '../utils/qualitySuite';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// 1) Hesap Güvenliği: Şifre Değiştirme & Diğer Cihazlardan Çıkış
// ===========================================================================

export function AccountSecurityCard({
  email,
  authMode,
}: {
  email: string;
  authMode: 'supabase' | 'demo';
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    if (authMode !== 'supabase' || !supabase || !isSupabaseConfigured) {
      setErrorMsg('Demo modunda şifre değiştirme kapalıdır. Gerçek hesapla giriş yaptığında kullanabilirsin.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Lütfen mevcut şifreni gir.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Yeni şifre alanları birbiriyle eşleşmiyor.');
      return;
    }
    setBusy(true);
    try {
      const verify = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: currentPassword,
      });
      if (verify.error) {
        setErrorMsg('Mevcut şifren doğrulanamadı. Lütfen kontrol edip tekrar dene.');
        return;
      }
      const updated = await supabase.auth.updateUser({ password: newPassword });
      if (updated.error) {
        setErrorMsg(updated.error.message || 'Şifre güncellenemedi.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Şifren başarıyla güncellendi.');
    } catch {
      setErrorMsg('Şifre güncellenirken bir sorun oluştu. Lütfen tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutOthers = async () => {
    setNotice(null);
    setErrorMsg(null);
    if (authMode !== 'supabase' || !supabase || !isSupabaseConfigured) {
      setNotice('Demo oturumunda yalnızca bu tarayıcı aktiftir.');
      return;
    }
    setBusy(true);
    try {
      const res = await supabase.auth.signOut({ scope: 'others' });
      if (res.error) {
        setErrorMsg(res.error.message || 'Diğer oturumlar kapatılamadı.');
        return;
      }
      setNotice('Diğer cihazlardaki aktif oturumlar güvenli şekilde kapatıldı.');
    } catch {
      setErrorMsg('Diğer oturumlar kapatılırken bir hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Hesap güvenliği ve şifre yönetimi"
      data-testid="account-security-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Hesap Güvenliği &amp; Oturumlar
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Mevcut şifreni doğrulayarak şifreni güncelleyebilir veya diğer cihazlardaki oturumları kapatabilirsin.
          </p>
        </div>
        <GlassActionButton
          type="button"
          variant="secondary"
          size="xs"
          disabled={busy}
          onClick={() => void handleSignOutOthers()}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Diğer Cihazlardan Çık
        </GlassActionButton>
      </div>

      <form onSubmit={(e) => void handleChangePassword(e)} className="grid gap-3 sm:grid-cols-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Mevcut Şifre</span>
          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••••"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Yeni Şifre</span>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="En az 6 karakter"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Yeni Şifre (Tekrar)</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Tekrar gir"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 text-xs">
            {errorMsg && (
              <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
                {errorMsg}
              </p>
            )}
            {notice && (
              <p role="status" className="font-semibold text-emerald-700 dark:text-emerald-300">
                {notice}
              </p>
            )}
          </div>
          <GlassActionButton type="submit" variant="primary" size="xs" disabled={busy}>
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
          </GlassActionButton>
        </div>
      </form>
    </section>
  );
}

// ===========================================================================
// 2) Deneme Sonrası "3 Günlük Mini Telafi Planı"
// ===========================================================================

export function ExamRemedialPlanCard({
  exams,
  existingBlocks,
  onApplyRemedialPlan,
}: {
  exams: TrialExamRecord[];
  existingBlocks: StudyBlock[];
  onApplyRemedialPlan?: (
    slots: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }>
  ) => Promise<void>;
}) {
  const latestExam = useMemo(() => {
    if (!exams || exams.length === 0) return null;
    return [...exams].sort(
      (a, b) => new Date(b.tarih || b.createdAt).getTime() - new Date(a.tarih || a.createdAt).getTime()
    )[0];
  }, [exams]);

  const slots = useMemo<RemedialPlanSlot[]>(
    () => buildExamRemedialPlan({ exam: latestExam, existingBlocks }),
    [latestExam, existingBlocks]
  );

  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setApplied(false);
    setErrorMsg(null);
  }, [latestExam?.id]);

  if (!latestExam || slots.length === 0 || !onApplyRemedialPlan) return null;

  const handleApply = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onApplyRemedialPlan(
        slots.map((s) => ({
          dersAdi: s.dersAdi,
          konuNotu: s.konuNotu,
          baslangicZamani: s.baslangicZamani,
          sureDk: s.sureDk,
          molaDk: s.molaDk,
        }))
      );
      setApplied(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Telafi blokları plana eklenemedi.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Deneme sonrası 3 günlük mini telafi önerisi"
      data-testid="exam-remedial-plan-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            3 Günlük Mini Telafi Önerisi ({latestExam.sinavAdi})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Son denemede en çok net kaybedilen 3 ders için boş saatlerine çakışmasız hafif tekrar blokları önerildi.
          </p>
        </div>
        <GlassActionButton
          type="button"
          variant="primary"
          size="xs"
          disabled={busy || applied}
          onClick={() => void handleApply()}
        >
          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          {applied ? 'Plana Eklendi ✓' : busy ? 'Ekleniyor...' : '3 Bloğu Plana Ekle'}
        </GlassActionButton>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
          {errorMsg}
        </p>
      )}

      <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
        {slots.map((slot) => {
          const dt = new Date(slot.baslangicZamani);
          const dayStr = new Intl.DateTimeFormat('tr-TR', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }).format(dt);
          const timeStr = new Intl.DateTimeFormat('tr-TR', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }).format(dt);
          return (
            <article
              key={slot.id}
              className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-slate-900 dark:text-white">{slot.dersAdi}</strong>
                <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  {slot.sureDk} dk
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">{slot.reason}</p>
              <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {dayStr} · {timeStr}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ===========================================================================
// 3) Tükenmişlik / Aşırı Yüklenme Erken Uyarısı
// ===========================================================================

export function BurnoutEarlyWarningCard({
  sessions,
  blocks,
  viewerRole,
  onLightenTomorrow,
}: {
  sessions: FocusSession[];
  blocks: StudyBlock[];
  viewerRole: 'ogrenci' | 'veli';
  onLightenTomorrow?: () => void;
}) {
  const report = useMemo(() => analyzeBurnoutSignals({ sessions, blocks }), [sessions, blocks]);
  if (report.level === 'calm') return null;

  const isElevated = report.level === 'elevated';

  return (
    <section
      aria-label="Haftalık tempo ve dinlenme dengesi önerisi"
      data-testid="burnout-early-warning-card"
      className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
        isElevated
          ? 'border-amber-300 bg-amber-50/85 dark:border-amber-500/40 dark:bg-amber-950/25'
          : 'border-sky-200 bg-sky-50/75 dark:border-sky-500/35 dark:bg-sky-950/20'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 max-w-2xl">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HeartHandshake
              className={`h-4 w-4 shrink-0 ${
                isElevated
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-sky-700 dark:text-sky-300'
              }`}
              aria-hidden="true"
            />
            {viewerRole === 'veli' ? 'Baskısız Tempo Desteği Önerisi' : 'Yumuşak Tempo Hatırlatması'}
          </h3>
          <p className="text-slate-700 dark:text-slate-200">
            {viewerRole === 'veli' ? report.parentMessage : report.studentMessage}
          </p>
        </div>
        {viewerRole === 'ogrenci' && onLightenTomorrow && report.shouldSuggestLighterTomorrow && (
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={onLightenTomorrow}>
            Yarını Hafiflet
          </GlassActionButton>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {report.signals.map((sig) => (
          <div
            key={sig.code}
            className="rounded-lg border border-slate-200/80 bg-white/75 px-3 py-2 dark:border-[#252d3d] dark:bg-[#07090d]/80"
          >
            <p className="font-semibold text-slate-900 dark:text-white">{sig.title}</p>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{sig.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ===========================================================================
// 4) Öğretmen Veli Toplantısı Tek Sayfalık Özet Kartı Yazdırma
// ===========================================================================

export function printParentMeetingOnePager(
  input: Parameters<typeof buildParentMeetingOnePagerHtml>[0]
) {
  const html = buildParentMeetingOnePagerHtml(input);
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
}

export function ParentMeetingOnePagerButton({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <GlassActionButton
      type="button"
      variant="secondary"
      size="xs"
      data-testid="print-parent-meeting-btn"
      onClick={onClick}
    >
      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
      Veli Görüşme Özeti (A4)
    </GlassActionButton>
  );
}

// ===========================================================================
// 5) Yanlış Kutusu İstemci İçi Soru Fotoğrafı Sıkıştırma
// ===========================================================================

export async function compressMistakeImageFile(
  file: File,
  maxDimension = 1200,
  quality = 0.72
): Promise<string | null> {
  if (typeof document === 'undefined' || !file.type.startsWith('image/')) return null;
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Görsel yüklenemedi'));
        el.src = objectUrl;
      });
      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 1) * scale));
      const h = Math.max(1, Math.round((img.height || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      // 240 KB altı güvenli yerel saklama sınırı
      if (dataUrl.length > 240_000) {
        return canvas.toDataURL('image/jpeg', 0.55);
      }
      return dataUrl;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}
