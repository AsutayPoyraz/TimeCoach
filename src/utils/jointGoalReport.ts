// src/utils/jointGoalReport.ts
// Madde 3: Öğretmen & Veli Yazdırılabilir Gelişim Karnesi ve Ortak Hedef Önerisi yardımcıları.

import type {
  ParentGoalContract,
  ParentStudentSummary,
  ParentTeacherMessage,
  TeacherPilotStats,
} from '../types/timecoach';
import type { TeacherEarlyWarningItem } from './coachingInsights';
import { summarizeParentBlocks } from './metrics';
import { validateGoalContractInput } from './smartFeatures';
import { formatDateTime24h } from './timeFormat';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface ParentPrintableReportData {
  studentName: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  parentName: string;
  generatedAtLabel: string;
  completedBlocks: number;
  missedOrDelayedBlocks: number;
  pendingBlocks: number;
  totalBlocks: number;
  weeklyFocusMinutes: number;
  weeklyTargetMinutes: number;
  completionPct: number;
  distractionWarnings: number;
  distractionTrendLabel: string;
  latestExamLabel: string | null;
  curriculumPct: number | null;
  mistakeSummaryLabel: string | null;
  contractSummaryLabel: string;
  recentBlocks: Array<{
    blockId: number;
    dersAdi: string;
    dateLabel: string;
    sureDk: number;
    durumLabel: string;
  }>;
}

export function computeParentPrintableReport(params: {
  student: ParentStudentSummary;
  parentName: string;
  now?: Date;
}): ParentPrintableReportData {
  const { student, parentName, now = new Date() } = params;
  const counts = summarizeParentBlocks({ blocks: student.haftalikBloklar });
  const weeklyTargetMinutes =
    student.goalContract?.haftalikOdakHedefDk ||
    student.haftalikHedefDk ||
    Math.max(120, (student.gunlukHedefDk || 150) * 7);
  const completionPct = Math.min(
    100,
    Math.max(0, Math.round((student.toplamOdakDakika / Math.max(1, weeklyTargetMinutes)) * 100))
  );

  const trend = student.dikkatTrendi ?? 'stabil';
  const distractionTrendLabel =
    trend === 'iyilesiyor' ? 'İyileşiyor' : trend === 'artiyor' ? 'Dikkat Artışı' : 'Stabil';

  const latestExamLabel = student.sonDenemeOzeti
    ? `${student.sonDenemeOzeti.sinavAdi} (${student.sonDenemeOzeti.sinavTipi}) · ${student.sonDenemeOzeti.toplamNet} Net`
    : null;

  const mistakeSummaryLabel = student.hataPaternOzeti
    ? `${student.hataPaternOzeti.pekistirilenKart}/${student.hataPaternOzeti.toplamKart} kart pekiştirildi · Baskın: ${student.hataPaternOzeti.baskinNedenEtiketi ?? 'Dengeli'}`
    : null;

  const contractSummaryLabel = student.goalContract
    ? `${student.goalContract.haftalikOdakHedefDk} dk / ${student.goalContract.haftalikBlokHedef} blok · ${
        student.goalContract.ogrenciOnayi && student.goalContract.veliOnayi
          ? 'Karşılıklı Onaylı'
          : student.goalContract.veliOnayi
          ? 'Öğrenci Onayı Bekleniyor'
          : 'Taslak'
      }${student.goalContract.odulHedefi ? ` · Ödül: ${student.goalContract.odulHedefi}` : ''}`
    : 'Henüz aktif ortak sözleşme tanımlanmadı';

  const recentBlocks = [...student.haftalikBloklar]
    .sort(
      (a, b) =>
        new Date(b.baslangicZamani).getTime() - new Date(a.baslangicZamani).getTime()
    )
    .slice(0, 8)
    .map((blk) => ({
      blockId: blk.blockId,
      dersAdi: blk.dersAdi,
      dateLabel: formatDateTime24h(blk.baslangicZamani),
      sureDk: blk.sureDk,
      durumLabel:
        blk.durum === 'tamamlandi'
          ? 'Tamamlandı'
          : blk.durum === 'atlandi'
          ? 'Kaçırıldı'
          : blk.durum === 'kurtarildi'
          ? 'Telafi Edildi'
          : 'Planlı',
    }));

  return {
    studentName: student.adSoyad,
    sinifDuzeyi: student.sinifDuzeyi,
    hedefSinav: student.hedefSinav,
    parentName,
    generatedAtLabel: formatDateTime24h(now),
    completedBlocks: counts.completed,
    missedOrDelayedBlocks: counts.missedOrDelayed,
    pendingBlocks: counts.pending,
    totalBlocks: counts.totalBlocks,
    weeklyFocusMinutes: student.toplamOdakDakika,
    weeklyTargetMinutes,
    completionPct,
    distractionWarnings: student.toplamDikkatUyarisi ?? 0,
    distractionTrendLabel,
    latestExamLabel,
    curriculumPct: student.mufredatOzeti ? student.mufredatOzeti.genelYuzde : null,
    mistakeSummaryLabel,
    contractSummaryLabel,
    recentBlocks,
  };
}

export interface TeacherPrintableReportData {
  teacherName: string;
  groupName: string;
  generatedAtLabel: string;
  totalStudents: number;
  completedSessions: number;
  avgCompletionPct: number;
  avgWeeklyFocusDk: number;
  avgDistractionWarnings: number;
  earlyWarningCount: number;
  subjectBreakdown: Array<{
    dersAdi: string;
    tamamlananSayisi: number;
    blokSayisi: number;
    pct: number;
  }>;
  priorityStudents: Array<{
    adSoyad: string;
    grupAdi: string;
    riskLevel: 'yuksek' | 'orta';
    summary: string;
  }>;
}

export function computeTeacherPrintableReport(params: {
  teacherName: string;
  groupName: string;
  stats: TeacherPilotStats | null;
  earlyWarningItems: TeacherEarlyWarningItem[];
  totalStudentsInGroups: number;
  now?: Date;
}): TeacherPrintableReportData {
  const {
    teacherName,
    groupName,
    stats,
    earlyWarningItems,
    totalStudentsInGroups,
    now = new Date(),
  } = params;

  const subjectBreakdown = (stats?.dersDagilimi ?? []).map((row) => ({
    dersAdi: row.dersAdi,
    tamamlananSayisi: row.tamamlananSayisi,
    blokSayisi: row.blokSayisi,
    pct: row.blokSayisi > 0 ? Math.round((row.tamamlananSayisi / row.blokSayisi) * 100) : 0,
  }));

  return {
    teacherName,
    groupName,
    generatedAtLabel: formatDateTime24h(now),
    totalStudents: stats?.toplamOgrenci ?? totalStudentsInGroups,
    completedSessions: stats?.toplamTamamlananOturum ?? 0,
    avgCompletionPct: stats?.ortalamaTamamlanmaOrani ?? 0,
    avgWeeklyFocusDk: stats?.ortalamaHaftalikOdakDk ?? 0,
    avgDistractionWarnings: stats?.ortalamaDikkatUyarisi ?? 0,
    earlyWarningCount: earlyWarningItems.length,
    subjectBreakdown,
    priorityStudents: earlyWarningItems.slice(0, 6).map((item) => ({
      adSoyad: item.adSoyad,
      grupAdi: item.grupAdi,
      riskLevel: item.riskLevel,
      summary: item.reasons.join(' · '),
    })),
  };
}

export function buildParentPrintableReportHtml(data: ParentPrintableReportData): string {
  const rows = data.recentBlocks
    .map(
      (b) =>
        `<tr><td>${escapeHtml(b.dersAdi)}</td><td>${escapeHtml(
          b.dateLabel
        )}</td><td>${b.sureDk} dk</td><td>${escapeHtml(b.durumLabel)}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>TimeCoach AI · Veli Gelişim Karnesi (${escapeHtml(data.studentName)})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { margin: 0 0 20px; color: #475569; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
    .card span { display: block; font-size: 12px; color: #475569; }
    .card strong { font-size: 18px; color: #0f172a; }
    .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 16px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>TimeCoach AI · Veli Gelişim &amp; Güven Karnesi</h1>
  <p class="sub">${escapeHtml(data.studentName)} (${escapeHtml(data.sinifDuzeyi)} · ${escapeHtml(
    data.hedefSinav
  )}) · Veli: ${escapeHtml(data.parentName)} · ${escapeHtml(data.generatedAtLabel)}</p>
  <div class="grid">
    <div class="card"><span>Haftalık Odak / Hedef</span><strong>${data.weeklyFocusMinutes} / ${
      data.weeklyTargetMinutes
    } dk (%${data.completionPct})</strong></div>
    <div class="card"><span>Tamamlanan Blok</span><strong>${data.completedBlocks} / ${
      data.totalBlocks
    } (Geciken: ${data.missedOrDelayedBlocks})</strong></div>
    <div class="card"><span>Dikkat Ritim Trendi</span><strong>${escapeHtml(
      data.distractionTrendLabel
    )} (${data.distractionWarnings} uyarı)</strong></div>
  </div>
  <div class="box">
    <strong>Ortak Hedef Sözleşmesi:</strong> ${escapeHtml(data.contractSummaryLabel)}
    ${
      data.latestExamLabel
        ? `<br /><strong>Son Deneme:</strong> ${escapeHtml(data.latestExamLabel)}`
        : ''
    }
    ${
      data.mistakeSummaryLabel
        ? `<br /><strong>Yanlış Kutusu Eğilimi:</strong> ${escapeHtml(data.mistakeSummaryLabel)}`
        : ''
    }
  </div>
  <table>
    <thead><tr><th>Ders</th><th>Tarih / Saat</th><th>Süre</th><th>Durum</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4">Blok kaydı bulunmuyor.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export interface JointGoalProposalDraft {
  ogrenciUserId: number;
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  veliNotu: string;
  odulHedefi: string | null;
  veliOnayi: true;
  ogrenciOnayi: false;
}

export function buildJointGoalProposalPatch(params: {
  ogrenciUserId: number;
  proposerRole: 'veli' | 'ogretmen';
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  odulHedefi?: string | null;
  note: string;
}): { ok: boolean; error?: string; patch?: JointGoalProposalDraft } {
  const check = validateGoalContractInput({
    haftalikOdakHedefDk: params.haftalikOdakHedefDk,
    haftalikBlokHedef: params.haftalikBlokHedef,
    odulHedefi: params.odulHedefi ?? undefined,
  });
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const cleanNote = params.note.trim();
  const prefixedNote =
    params.proposerRole === 'ogretmen'
      ? cleanNote.startsWith('Öğretmen Önerisi:')
        ? cleanNote
        : `Öğretmen Önerisi: ${cleanNote || 'Bu hafta önerilen odak ve blok hedeflerini birlikte deneyelim.'}`
      : cleanNote || 'Bu hafta ortak hedefi birlikte onaylayıp tamamlayalım.';

  return {
    ok: true,
    patch: {
      ogrenciUserId: params.ogrenciUserId,
      haftalikOdakHedefDk: Math.round(Number(params.haftalikOdakHedefDk)),
      haftalikBlokHedef: Math.round(Number(params.haftalikBlokHedef)),
      veliNotu: prefixedNote,
      odulHedefi: params.odulHedefi?.trim() ? params.odulHedefi.trim() : null,
      veliOnayi: true,
      ogrenciOnayi: false,
    },
  };
}

export function buildStudentGoalResponsePatch(params: {
  current: ParentGoalContract;
  accept: boolean;
  adjustedMinutes?: number;
  adjustedBlocks?: number;
  studentNote?: string;
}): {
  ogrenciUserId: number;
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  ogrenciNotu: string;
  ogrenciOnayi: boolean;
} {
  const mins = Math.min(
    3000,
    Math.max(30, Math.round(params.adjustedMinutes ?? params.current.haftalikOdakHedefDk))
  );
  const blks = Math.min(
    50,
    Math.max(1, Math.round(params.adjustedBlocks ?? params.current.haftalikBlokHedef))
  );
  const cleanNote = (params.studentNote ?? '').trim();
  return {
    ogrenciUserId: params.current.ogrenciUserId,
    haftalikOdakHedefDk: mins,
    haftalikBlokHedef: blks,
    ogrenciNotu:
      cleanNote ||
      (params.accept
        ? 'Ortak hedefi inceledim ve onayladım.'
        : 'Hedefi kendi tempoma göre uyarladım.'),
    ogrenciOnayi: true,
  };
}

export interface ParsedTeacherGoalProposal {
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  odulHedefi: string | null;
  note: string;
}

export function formatTeacherGoalProposalMessageBody(input: {
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  odulHedefi?: string | null;
  note: string;
}): string {
  const rewardPart = input.odulHedefi?.trim()
    ? ` · Ödül Önerisi: ${input.odulHedefi.trim()}`
    : '';
  return `[HEDEF_ONERISI:${Math.round(input.haftalikOdakHedefDk)}dk/${Math.round(
    input.haftalikBlokHedef
  )}blok] ${input.note.trim()}${rewardPart}`;
}

export function parseTeacherGoalProposalMessage(
  msg: ParentTeacherMessage
): ParsedTeacherGoalProposal | null {
  if (msg.gonderenRol !== 'ogretmen') return null;
  const match = /\[HEDEF_ONERISI:(\d+)dk\/(\d+)blok\]\s*([\s\S]*)/i.exec(msg.icerik);
  if (!match) return null;
  const haftalikOdakHedefDk = Number(match[1]);
  const haftalikBlokHedef = Number(match[2]);
  if (!Number.isFinite(haftalikOdakHedefDk) || !Number.isFinite(haftalikBlokHedef)) {
    return null;
  }
  const rest = match[3].trim();
  const rewardMatch = /(.*?)\s*·\s*Ödül Önerisi:\s*(.+)$/i.exec(rest);
  return {
    haftalikOdakHedefDk,
    haftalikBlokHedef,
    odulHedefi: rewardMatch ? rewardMatch[2].trim() : null,
    note: rewardMatch ? rewardMatch[1].trim() : rest,
  };
}
