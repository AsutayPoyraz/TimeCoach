// src/utils/uiSimplify.ts
// Arayüz sadeleştirme yardımcıları: Sade Mod durumu, "Bugün Tek Odak" blok seçici ve kategori tanımları.

import type { StudyBlock } from '../types/timecoach.ts';

export type ExamCategoryTab = 'records' | 'strategy' | 'optical' | 'stress' | 'target';
export type ReviewCategoryTab =
  | 'mistakes'
  | 'feynman'
  | 'curriculum'
  | 'flashcards'
  | 'books'
  | 'notes';
export type PlannerCategoryTab = 'plan' | 'tools';
export type ParentOverviewTab = 'daily' | 'empathy' | 'reports';
export type TeacherClassesTab = 'roster' | 'sprint' | 'goals';

export const SIMPLE_UI_STORAGE_PREFIX = 'timecoach_simple_ui_mode_v1_';

export function resolveSimpleUiStorageKey(userUid: string): string {
  const safe = String(userUid || 'demo').trim() || 'demo';
  return `${SIMPLE_UI_STORAGE_PREFIX}${safe}`;
}

export function readSimpleUiMode(userUid: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(resolveSimpleUiStorageKey(userUid)) === '1';
  } catch {
    return false;
  }
}

export function saveSimpleUiMode(userUid: string, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(resolveSimpleUiStorageKey(userUid), enabled ? '1' : '0');
  } catch {
    // depolama kapalıysa yoksay
  }
}

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Programım'ın üstündeki "Bugün Tek Odak" kahraman kartı için
 * en öncelikli sıradaki bekleyen bloğu seçer.
 */
export function pickTodayPrimaryFocusBlock(
  blocks: StudyBlock[],
  now: Date = new Date()
): {
  block: StudyBlock | null;
  isToday: boolean;
  pendingCountToday: number;
  totalPendingCount: number;
} {
  const pending = blocks
    .filter((b) => b.durum !== 'tamamlandi' && b.durum !== 'kurtarildi')
    .slice()
    .sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani));

  const todayYmd = toLocalYmd(now);
  const todayPending = pending.filter((b) => {
    const dt = new Date(b.baslangicZamani);
    return !Number.isNaN(dt.getTime()) && toLocalYmd(dt) === todayYmd;
  });

  const nextToday =
    todayPending.find((b) => {
      const dt = new Date(b.baslangicZamani);
      return dt.getTime() >= now.getTime() - 30 * 60_000;
    }) ?? todayPending[0];

  if (nextToday) {
    return {
      block: nextToday,
      isToday: true,
      pendingCountToday: todayPending.length,
      totalPendingCount: pending.length,
    };
  }

  return {
    block: pending[0] ?? null,
    isToday: false,
    pendingCountToday: 0,
    totalPendingCount: pending.length,
  };
}

export function normalizeExamCategoryTab(raw: string | undefined): ExamCategoryTab {
  if (
    raw === 'records' ||
    raw === 'strategy' ||
    raw === 'optical' ||
    raw === 'stress' ||
    raw === 'target'
  ) {
    return raw;
  }
  return 'records';
}

export function normalizeReviewCategoryTab(raw: string | undefined): ReviewCategoryTab {
  if (
    raw === 'mistakes' ||
    raw === 'feynman' ||
    raw === 'curriculum' ||
    raw === 'flashcards' ||
    raw === 'books' ||
    raw === 'notes'
  ) {
    return raw;
  }
  return 'mistakes';
}
