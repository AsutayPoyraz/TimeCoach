// src/lib/roomAndClassStore.ts
// Sosyal Odak Odaları için sunucu otoriteli senkron Pomodoro zamanlayıcı durumu
// ve Sınıf/Dershane grupları için sabitlenebilir sınıf duyuruları.

import type { ClassAnnouncement, RoomTimerState } from '../types/timecoach.ts';

const roomTimers = new Map<number, RoomTimerState>();
const groupAnnouncements = new Map<number, ClassAnnouncement[]>();
let nextAnnouncementId = 1000;

export function getRoomTimerState(
  odaId: number,
  activeParticipantCount = 1
): RoomTimerState {
  const existing = roomTimers.get(odaId);
  if (!existing) {
    const initial: RoomTimerState = {
      odaId,
      status: 'idle',
      phase: 'odak',
      focusMinutes: 50,
      breakMinutes: 10,
      remainingSecondsOnPause: 50 * 60,
      phaseEndsAt: null,
      startedByName: null,
      activeParticipantCount: Math.max(1, activeParticipantCount),
      updatedAt: new Date().toISOString(),
    };
    roomTimers.set(odaId, initial);
    return initial;
  }

  // Eğer süre dolduysa otomatik faz geçişini hesapla
  if (existing.status === 'running' && existing.phaseEndsAt) {
    const endMs = new Date(existing.phaseEndsAt).getTime();
    if (endMs <= Date.now()) {
      const nextPhase = existing.phase === 'odak' ? 'mola' : 'odak';
      const nextDurationSec =
        (nextPhase === 'odak' ? existing.focusMinutes : existing.breakMinutes) * 60;
      const updated: RoomTimerState = {
        ...existing,
        status: 'idle',
        phase: nextPhase,
        remainingSecondsOnPause: nextDurationSec,
        phaseEndsAt: null,
        activeParticipantCount: Math.max(1, activeParticipantCount),
        updatedAt: new Date().toISOString(),
      };
      roomTimers.set(odaId, updated);
      return updated;
    }
  }

  return {
    ...existing,
    activeParticipantCount: Math.max(1, activeParticipantCount),
  };
}

export function mutateRoomTimerState(params: {
  odaId: number;
  actorName: string;
  action: 'start' | 'pause' | 'reset' | 'switch_phase';
  focusMinutes?: number;
  breakMinutes?: number;
  activeParticipantCount: number;
}): RoomTimerState {
  const current = getRoomTimerState(params.odaId, params.activeParticipantCount);
  const safeFocus = Math.max(15, Math.min(90, Math.round(params.focusMinutes ?? current.focusMinutes)));
  const safeBreak = Math.max(5, Math.min(30, Math.round(params.breakMinutes ?? current.breakMinutes)));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.action === 'start') {
    const remainingSec =
      current.status === 'running' && current.phaseEndsAt
        ? Math.max(1, Math.ceil((new Date(current.phaseEndsAt).getTime() - nowMs) / 1000))
        : current.status === 'paused'
        ? Math.max(1, current.remainingSecondsOnPause)
        : (current.phase === 'odak' ? safeFocus : safeBreak) * 60;

    const next: RoomTimerState = {
      odaId: params.odaId,
      status: 'running',
      phase: current.phase,
      focusMinutes: safeFocus,
      breakMinutes: safeBreak,
      remainingSecondsOnPause: remainingSec,
      phaseEndsAt: new Date(nowMs + remainingSec * 1000).toISOString(),
      startedByName: params.actorName,
      activeParticipantCount: Math.max(1, params.activeParticipantCount),
      updatedAt: nowIso,
    };
    roomTimers.set(params.odaId, next);
    return next;
  }

  if (params.action === 'pause') {
    const remainingSec =
      current.status === 'running' && current.phaseEndsAt
        ? Math.max(0, Math.ceil((new Date(current.phaseEndsAt).getTime() - nowMs) / 1000))
        : current.remainingSecondsOnPause;

    const next: RoomTimerState = {
      ...current,
      status: 'paused',
      focusMinutes: safeFocus,
      breakMinutes: safeBreak,
      remainingSecondsOnPause: remainingSec,
      phaseEndsAt: null,
      activeParticipantCount: Math.max(1, params.activeParticipantCount),
      updatedAt: nowIso,
    };
    roomTimers.set(params.odaId, next);
    return next;
  }

  if (params.action === 'switch_phase') {
    const nextPhase = current.phase === 'odak' ? 'mola' : 'odak';
    const nextSec = (nextPhase === 'odak' ? safeFocus : safeBreak) * 60;
    const next: RoomTimerState = {
      odaId: params.odaId,
      status: 'idle',
      phase: nextPhase,
      focusMinutes: safeFocus,
      breakMinutes: safeBreak,
      remainingSecondsOnPause: nextSec,
      phaseEndsAt: null,
      startedByName: params.actorName,
      activeParticipantCount: Math.max(1, params.activeParticipantCount),
      updatedAt: nowIso,
    };
    roomTimers.set(params.odaId, next);
    return next;
  }

  // reset
  const resetSec = (current.phase === 'odak' ? safeFocus : safeBreak) * 60;
  const next: RoomTimerState = {
    odaId: params.odaId,
    status: 'idle',
    phase: current.phase,
    focusMinutes: safeFocus,
    breakMinutes: safeBreak,
    remainingSecondsOnPause: resetSec,
    phaseEndsAt: null,
    startedByName: params.actorName,
    activeParticipantCount: Math.max(1, params.activeParticipantCount),
    updatedAt: nowIso,
  };
  roomTimers.set(params.odaId, next);
  return next;
}

export function listGroupAnnouncements(grupId: number): ClassAnnouncement[] {
  return [...(groupAnnouncements.get(grupId) ?? [])];
}

export function addGroupAnnouncement(params: {
  grupId: number;
  yazarAdSoyad: string;
  baslik: string;
  icerik: string;
  oncelik: 'normal' | 'sinav_hatirlatma';
  pinned?: boolean;
}): ClassAnnouncement {
  const existing = groupAnnouncements.get(params.grupId) ?? [];
  const nextItem: ClassAnnouncement = {
    duyuruId: nextAnnouncementId++,
    grupId: params.grupId,
    yazarAdSoyad: params.yazarAdSoyad,
    baslik: params.baslik.trim().slice(0, 120),
    icerik: params.icerik.trim().slice(0, 800),
    oncelik: params.oncelik,
    pinned: params.pinned ?? true,
    createdAt: new Date().toISOString(),
  };
  groupAnnouncements.set(params.grupId, [nextItem, ...existing].slice(0, 20));
  return nextItem;
}

export function removeGroupAnnouncement(grupId: number, duyuruId: number): boolean {
  const existing = groupAnnouncements.get(grupId) ?? [];
  const filtered = existing.filter((a) => a.duyuruId !== duyuruId);
  if (filtered.length === existing.length) return false;
  groupAnnouncements.set(grupId, filtered);
  return true;
}

// ==========================================
// VERİTABANI KALICILIK KATMANI (PostgreSQL + Bellek İçi Mock)
// ==========================================

import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { roomTimerStates, sinifDuyurulari } from '../db/schema.ts';

export async function getRoomTimerStateDb(
  odaId: number,
  activeParticipantCount = 1
): Promise<RoomTimerState> {
  const rows = await db
    .select()
    .from(roomTimerStates)
    .where(eq(roomTimerStates.odaId, odaId))
    .limit(1);

  if (rows.length === 0) {
    const initial = getRoomTimerState(odaId, activeParticipantCount);
    await db
      .insert(roomTimerStates)
      .values({
        odaId: initial.odaId,
        status: initial.status,
        phase: initial.phase,
        focusMinutes: initial.focusMinutes,
        breakMinutes: initial.breakMinutes,
        remainingSecondsOnPause: initial.remainingSecondsOnPause,
        phaseEndsAt: initial.phaseEndsAt,
        startedByName: initial.startedByName,
        activeParticipantCount: initial.activeParticipantCount,
        updatedAt: initial.updatedAt,
      })
      .onConflictDoUpdate({
        target: roomTimerStates.odaId,
        set: {
          activeParticipantCount: Math.max(1, activeParticipantCount),
        },
      });
    return initial;
  }

  const row = rows[0];
  const state: RoomTimerState = {
    odaId: row.odaId,
    status: row.status as RoomTimerState['status'],
    phase: row.phase as RoomTimerState['phase'],
    focusMinutes: row.focusMinutes,
    breakMinutes: row.breakMinutes,
    remainingSecondsOnPause: row.remainingSecondsOnPause,
    phaseEndsAt: row.phaseEndsAt ?? null,
    startedByName: row.startedByName ?? null,
    activeParticipantCount: Math.max(1, activeParticipantCount),
    updatedAt: row.updatedAt,
  };
  roomTimers.set(odaId, state);
  const evaluated = getRoomTimerState(odaId, activeParticipantCount);
  if (
    evaluated.status !== state.status ||
    evaluated.phase !== state.phase ||
    evaluated.remainingSecondsOnPause !== state.remainingSecondsOnPause ||
    evaluated.phaseEndsAt !== state.phaseEndsAt
  ) {
    await db
      .update(roomTimerStates)
      .set({
        status: evaluated.status,
        phase: evaluated.phase,
        remainingSecondsOnPause: evaluated.remainingSecondsOnPause,
        phaseEndsAt: evaluated.phaseEndsAt,
        updatedAt: evaluated.updatedAt,
      })
      .where(eq(roomTimerStates.odaId, odaId));
  }
  return evaluated;
}

export async function mutateRoomTimerStateDb(params: {
  odaId: number;
  actorName: string;
  action: 'start' | 'pause' | 'reset' | 'switch_phase';
  focusMinutes?: number;
  breakMinutes?: number;
  activeParticipantCount: number;
}): Promise<RoomTimerState> {
  await getRoomTimerStateDb(params.odaId, params.activeParticipantCount);
  const next = mutateRoomTimerState(params);
  await db
    .insert(roomTimerStates)
    .values({
      odaId: next.odaId,
      status: next.status,
      phase: next.phase,
      focusMinutes: next.focusMinutes,
      breakMinutes: next.breakMinutes,
      remainingSecondsOnPause: next.remainingSecondsOnPause,
      phaseEndsAt: next.phaseEndsAt,
      startedByName: next.startedByName,
      activeParticipantCount: next.activeParticipantCount,
      updatedAt: next.updatedAt,
    })
    .onConflictDoUpdate({
      target: roomTimerStates.odaId,
      set: {
        status: next.status,
        phase: next.phase,
        focusMinutes: next.focusMinutes,
        breakMinutes: next.breakMinutes,
        remainingSecondsOnPause: next.remainingSecondsOnPause,
        phaseEndsAt: next.phaseEndsAt,
        startedByName: next.startedByName,
        activeParticipantCount: next.activeParticipantCount,
        updatedAt: next.updatedAt,
      },
    });
  return next;
}

export async function listGroupAnnouncementsDb(grupId: number): Promise<ClassAnnouncement[]> {
  const rows = await db
    .select()
    .from(sinifDuyurulari)
    .where(eq(sinifDuyurulari.grupId, grupId))
    .orderBy(desc(sinifDuyurulari.createdAt))
    .limit(20);
  return rows.map((r) => ({
    duyuruId: r.duyuruId,
    grupId: r.grupId,
    yazarAdSoyad: r.yazarAdSoyad,
    baslik: r.baslik,
    icerik: r.icerik,
    oncelik: (r.oncelik === 'sinav_hatirlatma' ? 'sinav_hatirlatma' : 'normal') as
      | 'normal'
      | 'sinav_hatirlatma',
    pinned: Boolean(r.pinned),
    createdAt: (r.createdAt ?? new Date()).toISOString(),
  }));
}

export async function addGroupAnnouncementDb(params: {
  grupId: number;
  yazarAdSoyad: string;
  baslik: string;
  icerik: string;
  oncelik: 'normal' | 'sinav_hatirlatma';
  pinned?: boolean;
}): Promise<ClassAnnouncement> {
  const inserted = await db
    .insert(sinifDuyurulari)
    .values({
      grupId: params.grupId,
      yazarAdSoyad: params.yazarAdSoyad,
      baslik: params.baslik.trim().slice(0, 120),
      icerik: params.icerik.trim().slice(0, 800),
      oncelik: params.oncelik,
      pinned: params.pinned ?? true,
    })
    .returning();
  const row = inserted[0];
  return {
    duyuruId: row.duyuruId,
    grupId: row.grupId,
    yazarAdSoyad: row.yazarAdSoyad,
    baslik: row.baslik,
    icerik: row.icerik,
    oncelik: row.oncelik as 'normal' | 'sinav_hatirlatma',
    pinned: row.pinned,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}

export async function removeGroupAnnouncementDb(
  grupId: number,
  duyuruId: number
): Promise<boolean> {
  const deleted = await db
    .delete(sinifDuyurulari)
    .where(and(eq(sinifDuyurulari.grupId, grupId), eq(sinifDuyurulari.duyuruId, duyuruId)))
    .returning();
  return deleted.length > 0;
}

