// src/utils/metrics.ts
// Tek Doğruluk Kaynağı (Single Source of Truth) veri modelleri,
// Veli & Öğretmen sayaç türetme fonksiyonları ve 24 saatlik zaman aritmetiği.

import type {
  BlockStatus as AppBlockStatus,
  FocusSession,
  StudyBlock as AppStudyBlock,
  TeacherPilotStats,
} from '../types/timecoach';

export type BlockStatus = 'completed' | 'missed' | 'delayed' | 'pending';
export type UserRole = 'student' | 'parent' | 'teacher';

export interface StudyBlock {
  id: string;
  studentId: string;
  subject: string;
  topic: string;
  date: string; // YYYY-MM-DD
  startTime: string; // 24s HH:mm (örn. "16:30")
  durationMin: number;
  status: BlockStatus;
}

export interface CompletedSession {
  id: string;
  studentId: string;
  classId: string;
  subject: string;
  topic: string;
  durationMin: number;
  completedAt: string;
}

/**
 * 24 saatlik HH:mm saatine dakika ekler (örn. addMinutes("16:30", 60) -> "17:30").
 */
export function addMinutes(startTime: string, durationMin: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  if (!match) {
    return startTime;
  }
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) {
    return startTime;
  }
  const totalMinutes = (((hours * 60 + mins + Math.round(durationMin)) % 1440) + 1440) % 1440;
  const outH = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const outM = (totalMinutes % 60).toString().padStart(2, '0');
  return `${outH}:${outM}`;
}

export type ParentBlockBucket = 'completed' | 'missedOrDelayed' | 'pending';

/**
 * Tek bir çalışma bloğunu birbirinden tamamen ayrık (mutually exclusive)
 * üç veli özet kategorisinden birine yerleştirir.
 */
export function classifyParentBlockStatus(
  block: { durum: AppBlockStatus; baslangicZamani: string },
  referenceDate: Date = new Date()
): ParentBlockBucket {
  if (block.durum === 'tamamlandi') {
    return 'completed';
  }
  const now = referenceDate.getTime();
  const isOverdue =
    block.durum === 'bekliyor' &&
    new Date(block.baslangicZamani).getTime() < now - 3 * 60 * 60 * 1000;

  if (block.durum === 'atlandi' || isOverdue) {
    return 'missedOrDelayed';
  }
  return 'pending';
}

export interface ParentBlockSummaryCounts {
  completed: number;
  missedOrDelayed: number;
  pending: number;
  totalBlocks: number;
  totalFocusedMinutes: number;
}

/**
 * Veli özet metriklerini tek bir blok listesi ve oturum dizisinden türetir.
 * Garanti: completed + missedOrDelayed + pending === blocks.length
 */
export function summarizeParentBlocks(params: {
  blocks: Array<Pick<AppStudyBlock, 'durum' | 'baslangicZamani'>>;
  sessions?: Array<Pick<FocusSession, 'gerceklesenSure'>>;
  referenceDate?: Date;
}): ParentBlockSummaryCounts {
  let completed = 0;
  let missedOrDelayed = 0;
  let pending = 0;

  for (const blk of params.blocks) {
    const bucket = classifyParentBlockStatus(blk, params.referenceDate);
    if (bucket === 'completed') {
      completed += 1;
    } else if (bucket === 'missedOrDelayed') {
      missedOrDelayed += 1;
    } else {
      pending += 1;
    }
  }

  const totalFocusedMinutes = (params.sessions ?? []).reduce(
    (acc, s) => acc + s.gerceklesenSure,
    0
  );

  return {
    completed,
    missedOrDelayed,
    pending,
    totalBlocks: params.blocks.length,
    totalFocusedMinutes,
  };
}

/**
 * Pilot öğretmen ekranı için 164 deterministik tamamlanmış oturum kaydı üretir.
 * Üst kart ve ders kırılım çubukları bu tek diziden beslenir (164 === 60 + 40 + 38 + 26).
 */
export function createDeterministicPilotCompletedSessions(
  referenceDate: Date = new Date()
): CompletedSession[] {
  const distribution: Array<{ subject: string; topic: string; count: number; durationMin: number }> = [
    { subject: 'Matematik', topic: 'Türev ve Analitik Tekrar', count: 60, durationMin: 70 },
    { subject: 'Fizik', topic: 'Newton Yasaları ve Vektörler', count: 40, durationMin: 70 },
    { subject: 'Türkçe', topic: 'Paragraf ve Dil Bilgisi', count: 38, durationMin: 70 },
    { subject: 'Kimya', topic: 'Gazlar ve Denge', count: 26, durationMin: 70 },
  ];

  const baseMs = referenceDate.getTime();
  const sessions: CompletedSession[] = [];
  let seq = 1;

  for (const item of distribution) {
    for (let i = 0; i < item.count; i += 1) {
      const studentIdx = ((seq - 1) % 28) + 1;
      const dayOffset = i % 7;
      const completedAt = new Date(baseMs - dayOffset * 86_400_000).toISOString();
      sessions.push({
        id: `pilot-sess-${seq}`,
        studentId: `pilot-student-${studentIdx}`,
        classId: '11-say-a',
        subject: item.subject,
        topic: item.topic,
        durationMin: item.durationMin,
        completedAt,
      });
      seq += 1;
    }
  }

  return sessions;
}

/**
 * Tek merkezli completedSessions dizisinden Öğretmen Paneli özet ve ders çubuklarını üretir.
 * Garanti: dersDagilimi toplam tamamlananSayisi === toplamTamamlananOturum === completedSessions.length
 */
export function computeTeacherStatsFromSessions(params: {
  completedSessions: CompletedSession[];
  plannedBlocksBySubject: Record<string, number>;
  totalStudents: number;
  averageDistractionWarnings?: number;
}): TeacherPilotStats {
  const totalCompleted = params.completedSessions.length;
  const studentCount = Math.max(1, params.totalStudents);

  const completedBySubject = new Map<string, number>();
  let totalFocusMin = 0;

  for (const sess of params.completedSessions) {
    completedBySubject.set(
      sess.subject,
      (completedBySubject.get(sess.subject) ?? 0) + 1
    );
    totalFocusMin += sess.durationMin;
  }

  const allSubjects = new Set<string>([
    ...Object.keys(params.plannedBlocksBySubject),
    ...completedBySubject.keys(),
  ]);

  const dersDagilimi = Array.from(allSubjects)
    .map((dersAdi) => {
      const tamamlananSayisi = completedBySubject.get(dersAdi) ?? 0;
      const planned = params.plannedBlocksBySubject[dersAdi] ?? tamamlananSayisi;
      return {
        dersAdi,
        blokSayisi: Math.max(planned, tamamlananSayisi),
        tamamlananSayisi,
      };
    })
    .sort((a, b) => b.tamamlananSayisi - a.tamamlananSayisi || b.blokSayisi - a.blokSayisi);

  const totalPlanned = dersDagilimi.reduce((acc, r) => acc + r.blokSayisi, 0);
  const avgCompletion =
    totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0;

  return {
    toplamOgrenci: params.totalStudents,
    toplamTamamlananOturum: totalCompleted,
    ortalamaTamamlanmaOrani: avgCompletion,
    ortalamaHaftalikOdakDk:
      params.totalStudents > 0 ? Math.round(totalFocusMin / studentCount) : 0,
    ortalamaDikkatUyarisi: params.averageDistractionWarnings ?? 2.3,
    dersDagilimi,
  };
}
