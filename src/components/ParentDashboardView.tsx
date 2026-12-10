// src/components/ParentDashboardView.tsx
// Veli rolü ana ekranı: A3 Odak oturumu kapatma onay istekleri (canlı WebSocket),
// 6 haneli davet koduyla öğrenci bağlama ve haftalık ilerleme özeti.

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { BellRing, Check, Download, Link2, Loader2, Printer, ShieldCheck, X } from 'lucide-react';
import type {
  FocusApprovalRequest,
  ParentStudentSummary,
  UserProfile,
} from '../types/timecoach';
import {
  buildWeeklyProgressReportHtml,
  toYmdLocal,
} from '../utils/academicFeatures';
import {
  classifyParentBlockStatus,
  summarizeParentBlocks,
} from '../utils/metrics';
import { formatTime24h } from '../utils/timeFormat';
import { KvkkRightsPanel } from './KvkkRightsPanel';

interface ParentDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  linkedStudents: ParentStudentSummary[];
  pendingFocusApprovals: FocusApprovalRequest[];
  isBusy: boolean;
  onRedeemCode: (code: string) => Promise<void>;
  onResolveFocusApproval: (
    istekId: number,
    decision: 'onaylandi' | 'reddedildi',
    veliNotu?: string
  ) => Promise<void>;
  onResetDemo: () => void;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

const TIME_FORMATTER = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function ParentDashboardView({
  profile,
  authMode,
  linkedStudents,
  pendingFocusApprovals,
  isBusy,
  onRedeemCode,
  onResolveFocusApproval,
  onResetDemo,
  onExportData,
  onDeleteAccount,
}: ParentDashboardViewProps) {
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [noteByRequestId, setNoteByRequestId] = useState<Record<number, string>>({});
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const redeemLockRef = useRef(false);
  const resolveLockRef = useRef(false);

  const pendingApprovals = pendingFocusApprovals.filter((r) => r.durum === 'bekliyor');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (redeemLockRef.current || isRedeeming || isBusy) return;
    setLocalError(null);
    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setLocalError('Lütfen öğrenciden aldığınız 6 haneli sayısal kodu girin.');
      return;
    }
    redeemLockRef.current = true;
    setIsRedeeming(true);
    try {
      await onRedeemCode(trimmed);
      setCode('');
    } catch {
      // Hata banner'ı üst kancada yönetilir
    } finally {
      redeemLockRef.current = false;
      setIsRedeeming(false);
    }
  };

  const handleResolveSafe = async (
    istekId: number,
    decision: 'onaylandi' | 'reddedildi',
    veliNotu?: string
  ) => {
    if (resolveLockRef.current || resolvingId !== null) return;
    resolveLockRef.current = true;
    setResolvingId(istekId);
    try {
      await onResolveFocusApproval(istekId, decision, veliNotu);
    } finally {
      resolveLockRef.current = false;
      setResolvingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-400">
            {profile.adSoyad} · Veli Hesabı {authMode === 'demo' ? '· Demo Modu' : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Veli Takip ve Onay Paneli
          </h1>
        </div>

        {authMode === 'demo' && (
          <button
            type="button"
            onClick={onResetDemo}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 min-h-[40px]"
          >
            Demo Verisini Sıfırla
          </button>
        )}
      </div>

      {/* A3: Odak Oturumu Kapatma Onay İstekleri */}
      <section
        aria-label="Bekleyen odak oturumu kapatma onayları"
        className="rounded-xl border border-amber-200 bg-white p-6 space-y-4 dark:border-amber-500/35 dark:bg-[#11161f]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Bekleyen Odak Oturumu Onay İstekleri ({pendingApprovals.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Varsayılan kural: Veli yanıtlayana kadar oturum açık kalır
          </span>
        </div>

        {pendingApprovals.length === 0 ? (
          <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
            Şu anda öğrenciden gelen bekleyen bir odak kapatma isteği yok.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingApprovals.map((req) => (
              <div
                key={req.istekId}
                className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3 dark:border-amber-500/30 dark:bg-amber-950/20"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {req.ogrenciAdSoyad || 'Bağlı Öğrenci'} · {req.dersAdi || 'Odak Bloğu'}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                      Hedef: {req.hedefSureDk} dk · Geçen: {req.gerceklesenSure} dk · Dikkat uyarısı:{' '}
                      {req.engellenenUygulamaSayisi}
                    </p>
                    {req.kesintiNedeni && (
                      <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">
                        Öğrenci notu: {req.kesintiNedeni}
                      </p>
                    )}
                  </div>
                  <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                    {formatTime24h(req.createdAt)}
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={noteByRequestId[req.istekId] ?? ''}
                    onChange={(e) =>
                      setNoteByRequestId((prev) => ({
                        ...prev,
                        [req.istekId]: e.target.value,
                      }))
                    }
                    placeholder="İsteğe bağlı veli notu (ör. 10 dk daha devam edelim)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={resolvingId === req.istekId}
                      onClick={() =>
                        void handleResolveSafe(
                          req.istekId,
                          'onaylandi',
                          noteByRequestId[req.istekId]
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 active:bg-emerald-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 min-h-[40px] disabled:opacity-60"
                    >
                      {resolvingId === req.istekId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Onayla ve Kaydet
                    </button>
                    <button
                      type="button"
                      disabled={resolvingId === req.istekId}
                      onClick={() =>
                        void handleResolveSafe(
                          req.istekId,
                          'reddedildi',
                          noteByRequestId[req.istekId]
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600 min-h-[40px] disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reddet (Devam Etsin)
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Öğrenci bağlama formu + Gizlilik notu */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              6 Haneli Veli Bağlantı Kodu ile Öğrenci Ekle
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Öğrenci, kendi hesabındaki Profilim sayfasından 15 dakika geçerli 6 haneli tek kullanımlık bağlantı kodunu üretip sizinle paylaşır.
            </p>
          </div>

          <form noValidate onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="parent-invite-code" className="sr-only">
              6 haneli bağlantı kodu
            </label>
            <input
              id="parent-invite-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (localError) setLocalError(null);
              }}
              placeholder="123456"
              className="w-36 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-center font-mono-tabular text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={isBusy || isRedeeming}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 disabled:opacity-60 min-h-[40px]"
            >
              {isRedeeming ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isRedeeming ? 'Bağlanıyor...' : 'Öğrenciyi Bağla'}
            </button>
          </form>
        </div>

        {localError && (
          <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
            {localError}
          </p>
        )}

        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>
            Gizlilik ilkesi gereği şifre paylaşımı yerine tek kullanımlık davet kodu kullanılır. Veli panelinde yalnızca haftalık çalışma bloklarının durumu, odak onayları ve süre özetleri gösterilir; öğrencinin AI Koç mesajları gizli tutulur.
          </span>
        </div>
      </section>

      {/* Bağlı öğrenciler */}
      {linkedStudents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Henüz bağlı bir öğrenci bulunmuyor
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Yukarıdaki alana öğrencinizden aldığınız 6 haneli davet kodunu girerek haftalık program özetini takip etmeye başlayabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {linkedStudents.map((student) => (
            <ParentStudentCard key={student.baglantiId} student={student} />
          ))}
        </div>
      )}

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

function ParentStudentCard({ student }: { student: ParentStudentSummary }) {
  const counts = useMemo(
    () => summarizeParentBlocks({ blocks: student.haftalikBloklar }),
    [student.haftalikBloklar]
  );

  const handleDownloadWeeklyReport = () => {
    const html = buildWeeklyProgressReportHtml({
      title: `${student.adSoyad} · Haftalık Çalışma Karnesi`,
      subtitle: `${student.sinifDuzeyi} · ${student.hedefSinav} · Günlük Hedef: ${student.gunlukHedefDk} dk`,
      studentSummary: student,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-veli-karne-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 dark:border-[#1f2633] dark:bg-[#0d1017]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {student.adSoyad}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {student.sinifDuzeyi} · {student.hedefSinav} · Günlük Hedef: {student.gunlukHedefDk} dk
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 mr-1">
            Toplam {counts.totalBlocks} blok
          </span>
          <button
            type="button"
            onClick={handleDownloadWeeklyReport}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Haftalık Karne İndir
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-800 dark:hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Yazdır
          </button>
        </div>
      </div>

      {/* 4 sütunlu özet metrikleri (tek doğruluk kaynağı: haftalikBloklar) */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-4">
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {counts.completed}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kaçırılan / Geciken</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-amber-700 dark:text-amber-400">
            {counts.missedOrDelayed}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bekleyen Blok</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white p-4 dark:bg-[#11161f]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Toplam Odak</p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
            {student.toplamOdakDakika} dk
          </p>
        </div>
      </div>

      {/* Haftalık blok özet listesi */}
      <div>
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Haftalık Program Durumu ({student.haftalikBloklar.length} Blok)
        </h3>
        {student.haftalikBloklar.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Henüz haftalık çalışma bloğu planlanmamış.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
            {student.haftalikBloklar.map((blk) => {
              const bucket = classifyParentBlockStatus(blk);
              return (
                <div
                  key={blk.blockId}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm dark:bg-[#07090d]"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{blk.dersAdi}</span>
                    <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {TIME_FORMATTER.format(new Date(blk.baslangicZamani))} · {blk.sureDk} dk
                    </span>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      bucket === 'completed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : bucket === 'missedOrDelayed'
                        ? blk.durum === 'atlandi'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                        : 'text-sky-800 dark:text-sky-400'
                    }`}
                  >
                    {bucket === 'completed'
                      ? 'Tamamlandı'
                      : bucket === 'missedOrDelayed'
                      ? blk.durum === 'atlandi'
                        ? 'Kaçırıldı'
                        : 'Gecikti'
                      : 'Planlandı'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
