// src/components/TeacherDashboardView.tsx
// Öğretmen rolü ana ekranı: Anonimleştirilmiş toplu pilot istatistikleri ve
// D4 Sınıf / Dershane Grupları + Ödev Değerlendirme yönetimi.

import { ShieldCheck } from 'lucide-react';
import type { ClassGroupSummary, TeacherPilotStats, UserProfile } from '../types/timecoach';
import { ClassGroupsView } from './ClassGroupsView';

interface TeacherDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  stats: TeacherPilotStats | null;
  classGroups: ClassGroupSummary[];
  onCreateGroup: (grupAdi: string) => Promise<void>;
  onJoinGroup: (davetKodu: string) => Promise<void>;
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    dosyaUrl?: string | null;
    dosyaAdi?: string | null;
    sonTarih?: string | null;
  }) => Promise<void>;
  onSubmitAssignment: (params: {
    odevId: number;
    cevapMetni?: string;
    cevapDosyaUrl?: string | null;
    cevapDosyaAdi?: string | null;
  }) => Promise<void>;
  onGradeSubmission: (
    cevapId: number,
    notPuan: string,
    ogretmenGeriBildirimi: string
  ) => Promise<void>;
}

export function TeacherDashboardView({
  profile,
  authMode,
  stats,
  classGroups,
  onCreateGroup,
  onJoinGroup,
  onCreateAssignment,
  onSubmitAssignment,
  onGradeSubmission,
}: TeacherDashboardViewProps) {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
          {profile.adSoyad} · Öğretmen Paneli {authMode === 'demo' ? '· Demo Modu' : ''}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Sınıf Grupları ve Toplu Pilot Özeti
        </h1>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <span>
          Öğrenci gizliliği kapsamında genel pilot metrikleri anonim olarak sunulur; bireysel ödev yanıtları ise yalnızca kendi davet kodunuzla katılan sınıf grubunuz içinde görünür.
        </span>
      </div>

      {stats && (
        <>
          <section
            aria-label="Anonim pilot metrikleri"
            className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] sm:grid-cols-4"
          >
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pilot Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {stats.toplamOgrenci}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan Oturum</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {stats.toplamTamamlananOturum}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Tamamlanma</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                %{stats.ortalamaTamamlanmaOrani}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Odak / Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {stats.ortalamaHaftalikOdakDk} dk
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Ders Bazlı Program Tamamlanma Dağılımı
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                Ort. dikkat uyarısı: {stats.ortalamaDikkatUyarisi} / öğrenci
              </span>
            </div>

            {stats.dersDagilimi.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Henüz ders bloğu verisi oluşmamış.</p>
            ) : (
              <div className="space-y-3">
                {stats.dersDagilimi.map((row) => {
                  const pct =
                    row.blokSayisi > 0
                      ? Math.round((row.tamamlananSayisi / row.blokSayisi) * 100)
                      : 0;
                  return (
                    <div key={row.dersAdi} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{row.dersAdi}</span>
                        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                          {row.tamamlananSayisi} / {row.blokSayisi} blok (%{pct})
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1f2633]">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* D4: Sınıf / Dershane Grupları ve Ödev Atama */}
      <ClassGroupsView
        role="ogretmen"
        groups={classGroups}
        onCreateGroup={onCreateGroup}
        onJoinGroup={onJoinGroup}
        onCreateAssignment={onCreateAssignment}
        onSubmitAssignment={onSubmitAssignment}
        onGradeSubmission={onGradeSubmission}
      />
    </div>
  );
}
