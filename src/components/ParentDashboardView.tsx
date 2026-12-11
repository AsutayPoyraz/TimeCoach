// src/components/ParentDashboardView.tsx
// Veli rolü ana ekranı: A3 Odak oturumu kapatma onay istekleri (canlı WebSocket),
// 6 haneli davet koduyla öğrenci bağlama ve haftalık ilerleme özeti.

import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  BellRing,
  BookOpen,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Download,
  FileSignature,
  History,
  Link2,
  Loader2,
  Megaphone,
  Printer,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  FocusApprovalRequest,
  ParentGoalContract,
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
import { resolveApprovalStudentName } from '../utils/parentSync';
import { buildParentDailyFocusTrend } from '../utils/phase3Features';
import { formatDateTime24h, formatTime24h } from '../utils/timeFormat';
import { KvkkRightsPanel } from './KvkkRightsPanel';

interface ParentDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  linkedStudents: ParentStudentSummary[];
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory?: FocusApprovalRequest[];
  isBusy: boolean;
  onRedeemCode: (code: string) => Promise<void>;
  onUnlinkStudent?: (baglantiId: number) => Promise<void>;
  onResolveFocusApproval: (
    istekId: number,
    decision: 'onaylandi' | 'reddedildi',
    veliNotu?: string
  ) => Promise<void>;
  onResetDemo: () => void;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSaveGoalContract?: (input: {
    ogrenciUserId: number;
    haftalikOdakHedefDk?: number;
    haftalikBlokHedef?: number;
    ogrenciNotu?: string;
    veliNotu?: string;
    ogrenciOnayi?: boolean;
    veliOnayi?: boolean;
  }) => Promise<ParentGoalContract>;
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
  approvalHistory = [],
  isBusy,
  onRedeemCode,
  onUnlinkStudent,
  onResolveFocusApproval,
  onResetDemo,
  onExportData,
  onDeleteAccount,
  onSaveGoalContract,
}: ParentDashboardViewProps) {
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [noteByRequestId, setNoteByRequestId] = useState<Record<number, string>>({});
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<number | null>(
    () => linkedStudents[0]?.ogrenciUserId ?? null
  );
  const [confirmUnlinkBaglantiId, setConfirmUnlinkBaglantiId] = useState<number | null>(null);
  const [unlinkingBaglantiId, setUnlinkingBaglantiId] = useState<number | null>(null);
  const redeemLockRef = useRef(false);
  const resolveLockRef = useRef(false);
  const unlinkLockRef = useRef(false);

  const pendingApprovals = pendingFocusApprovals.filter((r) => r.durum === 'bekliyor');
  const resolvedApprovalHistory = useMemo(
    () =>
      approvalHistory
        .filter((r) => r.durum === 'onaylandi' || r.durum === 'reddedildi')
        .sort(
          (a, b) =>
            new Date(b.yanitlanmaZamani || b.createdAt).getTime() -
            new Date(a.yanitlanmaZamani || a.createdAt).getTime()
        ),
    [approvalHistory]
  );

  const activeStudent = useMemo(
    () =>
      linkedStudents.find((s) => s.ogrenciUserId === activeStudentId) ??
      linkedStudents[0] ??
      null,
    [linkedStudents, activeStudentId]
  );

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
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Bağlantı kodu doğrulanamadı.'
      );
    } finally {
      redeemLockRef.current = false;
      setIsRedeeming(false);
    }
  };

  const handleUnlinkSafe = async (baglantiId: number) => {
    if (!onUnlinkStudent || unlinkLockRef.current) return;
    unlinkLockRef.current = true;
    setUnlinkingBaglantiId(baglantiId);
    try {
      await onUnlinkStudent(baglantiId);
      setConfirmUnlinkBaglantiId(null);
    } finally {
      unlinkLockRef.current = false;
      setUnlinkingBaglantiId(null);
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
                      {resolveApprovalStudentName(req, linkedStudents)} · {req.dersAdi || 'Odak Bloğu'}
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

      {/* Faz 3: Onay Geçmişi (Onaylanan / Reddedilen Oturum İstekleri ve Veli Notları) */}
      <section
        aria-label="Onay geçmişi"
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Onay Geçmişi ({resolvedApprovalHistory.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Verilen onay/ret kararları ve veli notları
          </span>
        </div>

        {resolvedApprovalHistory.length === 0 ? (
          <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
            Henüz yanıtlanmış bir odak onay isteği bulunmuyor.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
            {resolvedApprovalHistory.map((item) => {
              const isApproved = item.durum === 'onaylandi';
              return (
                <div
                  key={`hist-${item.istekId}`}
                  className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:bg-[#07090d]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isApproved
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {isApproved ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {isApproved ? 'Onaylandı' : 'Reddedildi'}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {resolveApprovalStudentName(item, linkedStudents)} · {item.dersAdi || 'Odak Bloğu'}
                      </span>
                    </div>
                    <p className="font-mono-tabular text-slate-600 dark:text-slate-300">
                      Gerçekleşen: {item.gerceklesenSure} dk / Hedef: {item.hedefSureDk} dk
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">
                      <span className="font-semibold">Veli Notu:</span>{' '}
                      {item.veliNotu && item.veliNotu.trim().length > 0
                        ? item.veliNotu
                        : 'Veli notu eklenmedi'}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {formatDateTime24h(item.yanitlanmaZamani || item.createdAt)}
                  </span>
                </div>
              );
            })}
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

      {/* Bağlı öğrenciler ve Çoklu Öğrenci Seçici */}
      {linkedStudents.length === 0 || !activeStudent ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#1f2633] dark:bg-[#0d1017]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Henüz bağlı bir öğrenci bulunmuyor
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Yukarıdaki alana öğrencinizden aldığınız 6 haneli davet kodunu girerek haftalık program özetini takip etmeye başlayabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mr-1">
                <Users className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                Bağlı Öğrenciler ({linkedStudents.length}):
              </span>
              <div role="tablist" aria-label="Bağlı öğrenci seçici" className="flex flex-wrap gap-1.5">
                {linkedStudents.map((student) => {
                  const isSelected = student.ogrenciUserId === activeStudent.ogrenciUserId;
                  return (
                    <button
                      key={student.baglantiId}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActiveStudentId(student.ogrenciUserId);
                        setConfirmUnlinkBaglantiId(null);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                        isSelected
                          ? 'bg-sky-800 text-white dark:bg-sky-700'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200'
                      }`}
                    >
                      {student.adSoyad}
                    </button>
                  );
                })}
              </div>
            </div>

            {onUnlinkStudent && (
              <div className="flex items-center gap-2">
                {confirmUnlinkBaglantiId === activeStudent.baglantiId ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                      Bağlantıyı kaldır?
                    </span>
                    <button
                      type="button"
                      disabled={unlinkingBaglantiId === activeStudent.baglantiId}
                      onClick={() => void handleUnlinkSafe(activeStudent.baglantiId)}
                      className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60 min-h-[36px]"
                    >
                      {unlinkingBaglantiId === activeStudent.baglantiId ? 'Kaldırılıyor...' : 'Evet, Kaldır'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnlinkBaglantiId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 min-h-[36px]"
                    >
                      Vazgeç
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmUnlinkBaglantiId(activeStudent.baglantiId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/50 min-h-[36px]"
                  >
                    <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                    Bağlantıyı Kaldır
                  </button>
                )}
              </div>
            )}
          </div>

          <ParentStudentCard
            key={activeStudent.baglantiId}
            student={activeStudent}
            onSaveGoalContract={onSaveGoalContract}
          />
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

function ParentStudentCard({
  student,
  onSaveGoalContract,
}: {
  student: ParentStudentSummary;
  onSaveGoalContract?: (input: {
    ogrenciUserId: number;
    haftalikOdakHedefDk?: number;
    haftalikBlokHedef?: number;
    ogrenciNotu?: string;
    veliNotu?: string;
    ogrenciOnayi?: boolean;
    veliOnayi?: boolean;
  }) => Promise<ParentGoalContract>;
}) {
  const counts = useMemo(
    () => summarizeParentBlocks({ blocks: student.haftalikBloklar }),
    [student.haftalikBloklar]
  );

  const initialContract = student.goalContract;
  const [contractGoalMin, setContractGoalMin] = useState<number>(
    initialContract?.haftalikOdakHedefDk ?? Math.max(120, student.gunlukHedefDk * 6)
  );
  const [contractGoalBlocks, setContractGoalBlocks] = useState<number>(
    initialContract?.haftalikBlokHedef ?? Math.max(6, counts.totalBlocks || 12)
  );
  const [contractParentNote, setContractParentNote] = useState<string>(
    initialContract?.veliNotu ?? ''
  );
  const [contractParentApproved, setContractParentApproved] = useState<boolean>(
    initialContract?.veliOnayi ?? false
  );
  const [isSavingContract, setIsSavingContract] = useState(false);
  const [contractNotice, setContractNotice] = useState<string | null>(null);
  const contractLockRef = useRef(false);

  const haftalikHedefDk =
    student.haftalikHedefDk ?? Math.max(120, student.gunlukHedefDk * 7);
  const haftalikTamamlanmaPct =
    student.haftalikHedefTamamlanmaYuzdesi ??
    Math.min(100, Math.round((student.toplamOdakDakika / haftalikHedefDk) * 100));

  const totalWarnings = student.toplamDikkatUyarisi ?? 0;
  const trend = student.dikkatTrendi ?? 'stabil';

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

  const handleSaveContract = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveGoalContract || contractLockRef.current) return;
    contractLockRef.current = true;
    setIsSavingContract(true);
    setContractNotice(null);
    try {
      await onSaveGoalContract({
        ogrenciUserId: student.ogrenciUserId,
        haftalikOdakHedefDk: Number(contractGoalMin) || 600,
        haftalikBlokHedef: Number(contractGoalBlocks) || 12,
        veliNotu: contractParentNote.trim(),
        veliOnayi: contractParentApproved,
      });
      setContractNotice('Haftalık hedef sözleşmesi başarıyla güncellendi.');
    } catch {
      setContractNotice('Sözleşme kaydedilemedi, lütfen tekrar deneyin.');
    } finally {
      contractLockRef.current = false;
      setIsSavingContract(false);
    }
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

      {/* Madde 10: Haftalık Hedef İlerlemesi ve Dikkat Trendi */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <CalendarCheck2 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Haftalık Odak Hedefi Tamamlanması
            </span>
            <span className="font-mono-tabular font-semibold text-sky-800 dark:text-sky-300">
              %{haftalikTamamlanmaPct}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-500"
              style={{ width: `${haftalikTamamlanmaPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            <span>Gerçekleşen: {student.toplamOdakDakika} dk</span>
            <span>Hedef: {haftalikHedefDk} dk</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Dikkat Uyarısı ve Ritim Trendi
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                trend === 'iyilesiyor'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : trend === 'artiyor'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-slate-200 text-slate-800 dark:bg-[#1f2633] dark:text-slate-200'
              }`}
            >
              {trend === 'iyilesiyor' ? (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              ) : trend === 'artiyor' ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {trend === 'iyilesiyor'
                ? 'İyileşiyor'
                : trend === 'artiyor'
                ? 'Artıyor (Dikkat)'
                : 'Stabil'}
            </span>
          </div>
          <p className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
            {totalWarnings} dikkat uyarısı{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              (Son 7 günlük odak oturumları toplamı)
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {trend === 'iyilesiyor'
              ? 'Öğrencinin dikkat dağınıklığı son oturumlarda belirgin şekilde azalmış.'
              : trend === 'artiyor'
              ? 'Son bloklarda sekme değiştirme sayısı artmış; çalışma ortamı düzeni önerilir.'
              : 'Çalışma oturumlarındaki dikkat uyarısı dengeli bir seyir izliyor.'}
          </p>
        </div>
      </div>

      {/* Faz 3: Günlük Odak Trendi ve 150 dk Günlük Hedef İlerleme Grafiği */}
      {(() => {
        const dailyGoalDk = student.gunlukHedefDk || 150;
        const dailyTrend =
          student.gunlukOdakTrendi && student.gunlukOdakTrendi.length > 0
            ? student.gunlukOdakTrendi
            : buildParentDailyFocusTrend({
                gunlukHedefDk: dailyGoalDk,
                blocks: student.haftalikBloklar,
                sessions: [],
              });
        const maxChartDk = Math.max(
          dailyGoalDk,
          ...dailyTrend.map((d) => Math.max(d.actualMinutes, d.plannedMinutes, d.targetMinutes)),
          60
        );
        const goalPctLine = Math.min(100, Math.round((dailyGoalDk / maxChartDk) * 100));
        const goalMetDays = dailyTrend.filter((d) => d.actualMinutes >= (d.targetMinutes || dailyGoalDk)).length;

        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Günlük Odak Trendi &amp; Hedef İlerlemesi ({dailyGoalDk} dk/gün)
                </h3>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {goalMetDays} / {dailyTrend.length} gün günlük hedefe ulaşıldı
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-7 gap-2">
                {dailyTrend.map((day) => (
                  <span
                    key={`val-${day.dateKey}`}
                    className="text-center font-mono-tabular text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {day.actualMinutes} dk
                  </span>
                ))}
              </div>

              <div className="relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-amber-600/80 dark:border-amber-400/75"
                  style={{ bottom: `${Math.min(92, Math.max(4, Math.round((goalPctLine / 100) * 92)))}px` }}
                />
                <div className="grid grid-cols-7 gap-2 items-end">
                  {dailyTrend.map((day) => {
                    const actualBarHeight = Math.max(
                      day.actualMinutes > 0 ? 8 : 2,
                      Math.round((day.actualMinutes / maxChartDk) * 90)
                    );
                    const plannedBarHeight = Math.max(
                      day.plannedMinutes > 0 ? 6 : 0,
                      Math.round((day.plannedMinutes / maxChartDk) * 90)
                    );
                    const hitTarget = day.actualMinutes >= (day.targetMinutes || dailyGoalDk);
                    return (
                      <div
                        key={day.dateKey}
                        className="flex h-24 w-full items-end justify-center gap-1 rounded-lg bg-white/80 px-1.5 pb-1 dark:bg-[#11161f]"
                        title={`${day.label}: Gerçekleşen ${day.actualMinutes} dk / Planlanan ${day.plannedMinutes} dk (Hedef ${day.targetMinutes} dk)`}
                      >
                        <div
                          className="w-2.5 rounded-t bg-slate-300 dark:bg-slate-600 transition-all"
                          style={{ height: `${plannedBarHeight}px` }}
                          aria-label={`${day.label} planlanan ${day.plannedMinutes} dakika`}
                        />
                        <div
                          className={`w-3.5 rounded-t transition-all ${
                            hitTarget
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-sky-600 dark:bg-sky-500'
                          }`}
                          style={{ height: `${actualBarHeight}px` }}
                          aria-label={`${day.label} gerçekleşen ${day.actualMinutes} dakika`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {dailyTrend.map((day) => (
                  <span
                    key={`lbl-${day.dateKey}`}
                    className="text-center text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    {day.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-sky-600 dark:bg-sky-500" aria-hidden="true" />
                Gerçekleşen Odak
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" aria-hidden="true" />
                Hedefe Ulaşan Gün (≥ {dailyGoalDk} dk)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
                Planlanan Süre
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t-2 border-dashed border-amber-500" aria-hidden="true" />
                Günlük Hedef Çizgisi ({dailyGoalDk} dk)
              </span>
            </div>
          </div>
        );
      })()}

      {/* Son Deneme Özeti (varsa) */}
      {student.sonDenemeOzeti && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-2 dark:border-sky-500/30 dark:bg-[#0f1b2b]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900 dark:text-sky-200">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Son Deneme Sınavı Özeti
            </span>
            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
              {student.sonDenemeOzeti.tarih}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <strong className="text-sm text-slate-900 dark:text-white">
              {student.sonDenemeOzeti.sinavAdi} ({student.sonDenemeOzeti.sinavTipi})
            </strong>
            <span className="rounded bg-sky-100 px-2 py-0.5 font-mono-tabular text-xs font-bold text-sky-900 dark:bg-sky-900/60 dark:text-sky-200">
              Toplam Net: {student.sonDenemeOzeti.toplamNet}
            </span>
            {student.sonDenemeOzeti.hedefNet && (
              <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                Hedef: {student.sonDenemeOzeti.hedefNet} Net
              </span>
            )}
          </div>
          {student.sonDenemeOzeti.zayifDers && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Geliştirme alanı:{' '}
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                {student.sonDenemeOzeti.zayifDers}
              </span>{' '}
              (Haftalık programda otomatik ağırlıklandırılmıştır).
            </p>
          )}
        </div>
      )}

      {/* Sabitlenen Sınıf Duyuruları (AI Koç mesajları ASLA buraya konmaz!) */}
      {(student.sinifDuyuruOzetleri?.length ?? 0) > 0 && (
        <div className="space-y-2">
          <h3 className="inline-flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            <Megaphone className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            Öğretmen Sınıf Duyuruları
          </h3>
          <div className="space-y-2">
            {student.sinifDuyuruOzetleri?.map((d, idx) => (
              <div
                key={`${d.baslik}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div>
                  <strong className="text-slate-900 dark:text-white">{d.baslik}</strong>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{d.icerik}</p>
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {toYmdLocal(new Date(d.createdAt))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Madde 10: Veli-Öğrenci Haftalık Hedef Sözleşmesi */}
      {onSaveGoalContract && (
        <form
          onSubmit={handleSaveContract}
          className="rounded-xl border border-sky-300 bg-white p-5 space-y-4 dark:border-sky-500/40 dark:bg-[#0d1017]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#1f2633]">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Haftalık Hedef Sözleşmesi (Veli &amp; Öğrenci)
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  initialContract?.ogrenciOnayi
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-700 dark:bg-[#1f2633] dark:text-slate-300'
                }`}
              >
                {initialContract?.ogrenciOnayi ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : null}
                {initialContract?.ogrenciOnayi ? 'Öğrenci Onayladı' : 'Öğrenci Onayı Bekleniyor'}
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`contract-goal-min-${student.ogrenciUserId}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Haftalık Toplam Odak Hedefi (Dakika)
              </label>
              <input
                id={`contract-goal-min-${student.ogrenciUserId}`}
                type="number"
                min={30}
                max={3000}
                step={15}
                value={contractGoalMin}
                onChange={(e) => setContractGoalMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
              />
            </div>
            <div>
              <label
                htmlFor={`contract-goal-blocks-${student.ogrenciUserId}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Haftalık Hedeflenen Blok Sayısı
              </label>
              <input
                id={`contract-goal-blocks-${student.ogrenciUserId}`}
                type="number"
                min={1}
                max={50}
                value={contractGoalBlocks}
                onChange={(e) => setContractGoalBlocks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
              />
            </div>
          </div>

          {initialContract?.ogrenciNotu && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Öğrencinin Sözleşme Notu:
              </span>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">{initialContract.ogrenciNotu}</p>
            </div>
          )}

          <div>
            <label
              htmlFor={`contract-parent-note-${student.ogrenciUserId}`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Veli Notu / Teşvik Mesajı
            </label>
            <input
              id={`contract-parent-note-${student.ogrenciUserId}`}
              type="text"
              value={contractParentNote}
              onChange={(e) => setContractParentNote(e.target.value)}
              placeholder="Örn: Bu hafta TYT Matematik ve Paragraf bloklarını eksiksiz tamamlarsan pazar günü ödül planlayalım."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={contractParentApproved}
                onChange={(e) => setContractParentApproved(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-800 focus:ring-sky-600 dark:border-[#252d3d] dark:bg-[#07090d]"
              />
              <span>Veli olarak bu haftalık hedefleri ve şartları onaylıyorum</span>
            </label>

            <button
              type="submit"
              disabled={isSavingContract}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-60 min-h-[40px]"
            >
              {isSavingContract ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isSavingContract ? 'Kaydediliyor...' : 'Sözleşmeyi Kaydet'}
            </button>
          </div>

          {contractNotice && (
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              {contractNotice}
            </p>
          )}
        </form>
      )}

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
                  <div className="space-y-0.5">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{blk.dersAdi}</span>
                      <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {TIME_FORMATTER.format(new Date(blk.baslangicZamani))}
                      </span>
                    </div>
                    <p className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                      Planlanan: {blk.sureDk} dk · Gerçekleşen:{' '}
                      {blk.gerceklesenSureDk !== null && blk.gerceklesenSureDk !== undefined
                        ? `${blk.gerceklesenSureDk} dk`
                        : '—'}
                    </p>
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
