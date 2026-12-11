// src/components/TeacherDashboardView.tsx
// Öğretmen rolü ana ekranı: Anonimleştirilmiş toplu pilot istatistikleri ve
// D4 Sınıf / Dershane Grupları + Ödev Değerlendirme yönetimi.

import { useEffect, useMemo, useState } from 'react';
import { Download, Filter, Printer, ShieldCheck } from 'lucide-react';
import type {
  AssignmentAiReviewResult,
  ClassAssignmentSubmission,
  ClassGroupSummary,
  TeacherPilotStats,
  UserProfile,
} from '../types/timecoach';
import {
  buildWeeklyProgressReportHtml,
  toYmdLocal,
} from '../utils/academicFeatures';
import { computeGroupFilteredTeacherStats } from '../utils/phase3Features';
import { ClassGroupsView } from './ClassGroupsView';
import { KvkkRightsPanel } from './KvkkRightsPanel';

interface TeacherDashboardViewProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  isBusy: boolean;
  stats: TeacherPilotStats | null;
  classGroups: ClassGroupSummary[];
  onSelectPilotGroupFilter?: (grupId?: number | 'all') => Promise<void>;
  onCreateGroup: (grupAdi: string) => Promise<void>;
  onUpdateGroup?: (grupId: number, grupAdi: string) => Promise<void>;
  onDeleteGroup?: (grupId: number) => Promise<void>;
  onRemoveStudentFromGroup?: (grupId: number, ogrenciUserId: number) => Promise<void>;
  onJoinGroup: (davetKodu: string) => Promise<void>;
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    dosyaUrl?: string | null;
    dosyaAdi?: string | null;
    sonTarih?: string | null;
  }) => Promise<void>;
  onUpdateAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string;
    sonTarih?: string | null;
  }) => Promise<void>;
  onDeleteAssignment?: (odevId: number) => Promise<void>;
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
  onCreateAnnouncement?: (params: {
    grupId: number;
    baslik: string;
    icerik: string;
    oncelik: 'normal' | 'sinav_hatirlatma';
  }) => Promise<void>;
  onDeleteAnnouncement?: (grupId: number, duyuruId: number) => Promise<void>;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  hasActiveAiProvider?: boolean;
  onAnalyzeAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    submissions: ClassAssignmentSubmission[];
    useAi?: boolean;
  }) => Promise<AssignmentAiReviewResult>;
}

export function TeacherDashboardView({
  profile,
  authMode,
  isBusy,
  stats,
  classGroups,
  onSelectPilotGroupFilter,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onRemoveStudentFromGroup,
  onJoinGroup,
  onCreateAssignment,
  onUpdateAssignment,
  onDeleteAssignment,
  onSubmitAssignment,
  onGradeSubmission,
  onCreateAnnouncement,
  onDeleteAnnouncement,
  onExportData,
  onDeleteAccount,
  hasActiveAiProvider = false,
  onAnalyzeAssignment,
}: TeacherDashboardViewProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<number | 'all'>('all');

  useEffect(() => {
    if (
      selectedGroupId !== 'all' &&
      !classGroups.some((g) => g.grupId === selectedGroupId)
    ) {
      setSelectedGroupId('all');
      void onSelectPilotGroupFilter?.('all');
    }
  }, [classGroups, onSelectPilotGroupFilter, selectedGroupId]);

  const filteredStats = useMemo(
    () =>
      computeGroupFilteredTeacherStats({
        overallStats: stats,
        selectedGroupId,
        groups: classGroups,
        perGroupStatsMap: stats?.sinifBazliIstatistikler,
      }),
    [stats, selectedGroupId, classGroups]
  );

  const reconciledStats = useMemo(() => {
    if (!filteredStats) return null;
    const totalFromSubjects = filteredStats.dersDagilimi.reduce(
      (acc, row) => acc + row.tamamlananSayisi,
      0
    );
    const totalSessions =
      filteredStats.dersDagilimi.length > 0
        ? totalFromSubjects
        : filteredStats.toplamTamamlananOturum;
    return {
      ...filteredStats,
      toplamTamamlananOturum: totalSessions,
    };
  }, [filteredStats]);

  const selectedGroupName = useMemo(() => {
    if (selectedGroupId === 'all') return 'Tüm Sınıflar (Pilot Geneli)';
    return classGroups.find((g) => g.grupId === selectedGroupId)?.grupAdi ?? 'Seçili Sınıf';
  }, [classGroups, selectedGroupId]);

  const handleGroupFilterChange = (nextValue: string) => {
    const nextId: number | 'all' = nextValue === 'all' ? 'all' : Number(nextValue);
    setSelectedGroupId(nextId);
    void onSelectPilotGroupFilter?.(nextId);
  };

  const handleDownloadClassReport = () => {
    const html = buildWeeklyProgressReportHtml({
      title: 'TimeCoach AI · Sınıf & Pilot Haftalık Raporu',
      subtitle: `${profile.adSoyad} · ${selectedGroupName} · ${classGroups.length} Sınıf Grubu`,
      teacherStats: reconciledStats,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-sinif-raporu-${toYmdLocal(new Date())}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-400">
            {profile.adSoyad} · Öğretmen Paneli {authMode === 'demo' ? '· Demo Modu' : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Sınıf Grupları ve Toplu Pilot Özeti
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 dark:border-[#252d3d] dark:bg-[#11161f] min-h-[40px]">
            <Filter className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <label htmlFor="teacher-pilot-group-filter" className="sr-only">
              Pilot metrik sınıf filtresi
            </label>
            <select
              id="teacher-pilot-group-filter"
              aria-label="Pilot metrik sınıf filtresi"
              value={selectedGroupId === 'all' ? 'all' : String(selectedGroupId)}
              onChange={(e) => handleGroupFilterChange(e.target.value)}
              className="bg-transparent pr-2 text-xs font-semibold text-slate-800 focus:outline-none dark:text-slate-100 min-h-[32px]"
            >
              <option value="all" className="bg-white text-slate-900 dark:bg-[#11161f] dark:text-slate-100">
                Tüm Sınıflar (Pilot Geneli)
              </option>
              {classGroups.map((g) => (
                <option
                  key={g.grupId}
                  value={String(g.grupId)}
                  className="bg-white text-slate-900 dark:bg-[#11161f] dark:text-slate-100"
                >
                  {g.grupAdi}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleDownloadClassReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[40px]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Sınıf Raporu İndir
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-800 dark:hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[40px]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Yazdır
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <span>
          Öğrenci gizliliği kapsamında genel pilot metrikleri anonim olarak sunulur; bireysel ödev yanıtları ise yalnızca kendi davet kodunuzla katılan sınıf grubunuz içinde görünür. Şu an görüntülenen kapsam:{' '}
          <strong className="font-semibold text-slate-900 dark:text-white">{selectedGroupName}</strong>.
        </span>
      </div>

      {reconciledStats && (
        <>
          <section
            aria-label="Anonim pilot metrikleri"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633] md:grid-cols-4"
          >
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pilot Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.toplamOgrenci}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tamamlanan Oturum</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.toplamTamamlananOturum}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Tamamlanma</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                %{reconciledStats.ortalamaTamamlanmaOrani}
              </p>
            </div>
            <div className="bg-white p-5 dark:bg-[#0d1017]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ort. Odak / Öğrenci</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {reconciledStats.ortalamaHaftalikOdakDk} dk
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Ders Bazlı Program Tamamlanma Dağılımı
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                Ort. dikkat uyarısı: {reconciledStats.ortalamaDikkatUyarisi} / öğrenci
              </span>
            </div>

            {reconciledStats.dersDagilimi.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Henüz ders bloğu verisi oluşmamış.</p>
            ) : (
              <div className="space-y-3">
                {reconciledStats.dersDagilimi.map((row) => {
                  const pct =
                    row.blokSayisi > 0
                      ? Math.round((row.tamamlananSayisi / row.blokSayisi) * 100)
                      : 0;
                  return (
                    <div key={row.dersAdi} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{row.dersAdi}</span>
                        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                          {row.tamamlananSayisi} / {row.blokSayisi} oturum (%{pct})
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
        onUpdateGroup={onUpdateGroup}
        onDeleteGroup={onDeleteGroup}
        onRemoveStudentFromGroup={onRemoveStudentFromGroup}
        onJoinGroup={onJoinGroup}
        onCreateAssignment={onCreateAssignment}
        onUpdateAssignment={onUpdateAssignment}
        onDeleteAssignment={onDeleteAssignment}
        onSubmitAssignment={onSubmitAssignment}
        onGradeSubmission={onGradeSubmission}
        onCreateAnnouncement={onCreateAnnouncement}
        onDeleteAnnouncement={onDeleteAnnouncement}
        hasActiveAiProvider={hasActiveAiProvider}
        onAnalyzeAssignment={onAnalyzeAssignment}
      />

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
