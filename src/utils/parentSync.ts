// src/utils/parentSync.ts
// Veli onay aksiyonlarında atomik istatistik/blok senkronizasyonu ve reaktif öğrenci ad çözümlemesi.

import type {
  FocusApprovalRequest,
  FocusSession,
  ParentStudentSummary,
  StudyBlock,
} from '../types/timecoach';
import { summarizeParentBlocks } from './metrics';
import { toYmdLocal } from './academicFeatures';

/**
 * Onay isteği kartında statik metin yerine bağlı öğrenciler listesinden
 * öğrenci adını reaktif olarak çözümler (stale state önlemi).
 */
export function resolveApprovalStudentName(
  request: Pick<FocusApprovalRequest, 'ogrenciUserId' | 'ogrenciAdSoyad'>,
  linkedStudents: ReadonlyArray<Pick<ParentStudentSummary, 'ogrenciUserId' | 'adSoyad'>>
): string {
  const matched = linkedStudents.find((s) => s.ogrenciUserId === request.ogrenciUserId);
  if (matched?.adSoyad?.trim()) {
    return matched.adSoyad.trim();
  }
  return request.ogrenciAdSoyad?.trim() || 'Bağlı Öğrenci';
}

export interface AtomicFocusApprovalInput {
  pendingApprovals: FocusApprovalRequest[];
  blocks: StudyBlock[];
  sessions: FocusSession[];
  linkedStudents: ParentStudentSummary[];
  istekId: number;
  decision: 'onaylandi' | 'reddedildi';
  veliNotu?: string;
  now?: Date;
}

export interface AtomicFocusApprovalResult {
  found: boolean;
  nextPendingApprovals: FocusApprovalRequest[];
  nextBlocks: StudyBlock[];
  nextSessions: FocusSession[];
  nextLinkedStudents: ParentStudentSummary[];
  newSession: FocusSession | null;
  resolvedRequest: FocusApprovalRequest | null;
}

/**
 * Veli `Onayla ve Kaydet` veya `Reddet` kararını tek bir atomik adımda uygular:
 * (a) İsteği bekleyen onay listesinden çıkarır,
 * (b) Onay durumunda ilgili `blockId` kaydının durumunu `tamamlandi` yapar,
 * (c) Gerçekleşen oturum süresini `sessions` ve bağlı öğrenci istatistiklerine (`toplamOdakDakika`, blok özetleri, hedef %) ekler.
 */
export function applyFocusApprovalAtomic(
  input: AtomicFocusApprovalInput
): AtomicFocusApprovalResult {
  const target = input.pendingApprovals.find((p) => p.istekId === input.istekId);
  if (!target) {
    return {
      found: false,
      nextPendingApprovals: input.pendingApprovals,
      nextBlocks: input.blocks,
      nextSessions: input.sessions,
      nextLinkedStudents: input.linkedStudents,
      newSession: null,
      resolvedRequest: null,
    };
  }

  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const cleanNote = input.veliNotu?.trim() || null;

  const nextPendingApprovals = input.pendingApprovals.filter(
    (p) => p.istekId !== input.istekId
  );

  const resolvedRequest: FocusApprovalRequest = {
    ...target,
    durum: input.decision,
    veliNotu: cleanNote,
    yanitlanmaZamani: now.toISOString(),
  };

  if (input.decision !== 'onaylandi') {
    return {
      found: true,
      nextPendingApprovals,
      nextBlocks: input.blocks,
      nextSessions: input.sessions,
      nextLinkedStudents: input.linkedStudents,
      newSession: null,
      resolvedRequest,
    };
  }

  const realizedMinutes = Math.max(0, Math.round(target.gerceklesenSure || 0));
  const realizedSeconds = Math.max(
    realizedMinutes * 60,
    Math.round(target.gerceklesenSaniye || realizedMinutes * 60)
  );
  const startIso = new Date(nowMs - realizedSeconds * 1000).toISOString();
  const endIso = now.toISOString();

  const newSession: FocusSession = {
    sessionId: nowMs,
    blockId: target.blockId,
    userId: target.ogrenciUserId,
    hedefSureDk: target.hedefSureDk,
    gerceklesenSure: realizedMinutes,
    gerceklesenSaniye: realizedSeconds,
    molaVerilenDk: Math.max(0, Math.round(target.molaVerilenDk ?? 0)),
    engellenenUygulamaSayisi: Math.max(0, target.engellenenUygulamaSayisi || 0),
    kesintiNedeni: target.kesintiNedeni,
    veliOnayDurumu: 'onaylandi',
    baslangicZamani: startIso,
    bitisZamani: endIso,
  };

  const nextSessions = [newSession, ...input.sessions];
  const nextBlocks = input.blocks.map((b) =>
    b.blockId === target.blockId ? { ...b, durum: 'tamamlandi' as const } : b
  );

  const nextLinkedStudents = input.linkedStudents.map((student) => {
    if (student.ogrenciUserId !== target.ogrenciUserId) {
      return student;
    }

    const hasBlock = student.haftalikBloklar.some((b) => b.blockId === target.blockId);
    const updatedBloklar = hasBlock
      ? student.haftalikBloklar.map((b) =>
          b.blockId === target.blockId
            ? {
                ...b,
                durum: 'tamamlandi' as const,
                gerceklesenSureDk: (b.gerceklesenSureDk ?? 0) + realizedMinutes,
              }
            : b
        )
      : [
          ...student.haftalikBloklar,
          {
            blockId: target.blockId,
            dersAdi: target.dersAdi || 'Odak Bloğu',
            baslangicZamani: startIso,
            sureDk: target.hedefSureDk || realizedMinutes,
            gerceklesenSureDk: realizedMinutes,
            durum: 'tamamlandi' as const,
          },
        ];

    const summary = summarizeParentBlocks({
      blocks: updatedBloklar,
      referenceDate: now,
    });

    const todayKey = toYmdLocal(now);
    const updatedTrend = student.gunlukOdakTrendi?.map((pt) =>
      pt.dateKey === todayKey
        ? { ...pt, actualMinutes: Math.max(0, pt.actualMinutes + realizedMinutes) }
        : pt
    );

    const nextTotalFocus = Math.max(0, (student.toplamOdakDakika || 0) + realizedMinutes);
    const weeklyGoalMin =
      student.haftalikHedefDk ?? Math.max(60, Math.round((student.gunlukHedefDk || 150) * 7));
    const nextGoalPct = Math.min(100, Math.max(0, Math.round((nextTotalFocus / weeklyGoalMin) * 100)));
    const nextWarnings =
      (student.toplamDikkatUyarisi ?? 0) + Math.max(0, target.engellenenUygulamaSayisi || 0);

    return {
      ...student,
      haftalikBloklar: updatedBloklar,
      ...(updatedTrend ? { gunlukOdakTrendi: updatedTrend } : {}),
      tamamlananOturumSayisi: summary.completed,
      kacirilanOturumSayisi: summary.missedOrDelayed,
      bekleyenBlokSayisi: summary.pending,
      toplamOdakDakika: nextTotalFocus,
      haftalikHedefDk: weeklyGoalMin,
      haftalikHedefTamamlanmaYuzdesi: nextGoalPct,
      toplamDikkatUyarisi: nextWarnings,
    };
  });

  return {
    found: true,
    nextPendingApprovals,
    nextBlocks,
    nextSessions,
    nextLinkedStudents,
    newSession,
    resolvedRequest,
  };
}

/**
 * Velinin bir öğrenci bağlantısını kaldırması durumunda liste ve yetim onay isteklerini temizler.
 */
export function unlinkStudentFromParentState(params: {
  linkedStudents: ParentStudentSummary[];
  pendingApprovals: FocusApprovalRequest[];
  baglantiId: number;
}): {
  removedStudent: ParentStudentSummary | null;
  nextLinkedStudents: ParentStudentSummary[];
  nextPendingApprovals: FocusApprovalRequest[];
} {
  const target = params.linkedStudents.find((s) => s.baglantiId === params.baglantiId) ?? null;
  if (!target) {
    return {
      removedStudent: null,
      nextLinkedStudents: params.linkedStudents,
      nextPendingApprovals: params.pendingApprovals,
    };
  }
  const nextLinkedStudents = params.linkedStudents.filter(
    (s) => s.baglantiId !== params.baglantiId
  );
  const stillLinkedSameStudent = nextLinkedStudents.some(
    (s) => s.ogrenciUserId === target.ogrenciUserId
  );
  const nextPendingApprovals = stillLinkedSameStudent
    ? params.pendingApprovals
    : params.pendingApprovals.filter((r) => r.ogrenciUserId !== target.ogrenciUserId);

  return {
    removedStudent: target,
    nextLinkedStudents,
    nextPendingApprovals,
  };
}
