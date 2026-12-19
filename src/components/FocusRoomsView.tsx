// src/components/FocusRoomsView.tsx
// D1: Sosyal Odak Odaları — Oda kurma, davet koduyla katılma (kurucu onayı zorunlu),
// canlı sohbet, dahili AI katılımcı (@ai) ve reşit olmayan kullanıcılar için moderasyon + şikayet araçları.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  Copy,
  Flag,
  Flame,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  Sparkles,
  Timer,
  Trophy,
  UserCheck,
  UserMinus,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  FocusRoomDetail,
  ParentGoalContract,
  SilentStudyPairRecord,
  UserProfile,
} from '../types/timecoach';
import { supabase } from '../lib/supabase';
import { getWeeklyXpLeague } from '../lib/v2Service';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { computeSyncedRoomRemainingSeconds } from '../utils/academicFeatures';
import { computeRoomSocialSyncState } from '../utils/phase4Features';
import { formatTime24h } from '../utils/timeFormat';
import { ContractRewardBar } from './ContractRewardBar';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';
import { TeamFocusMarathonCard } from './AdvancedSuiteTools';
import { QrInviteButton } from './ParentTeacherExpansionTools';
import { StudyBuddyCard } from './StudentExpansionTools';

interface RoomPresencePeer {
  userId: number;
  name: string;
  status: 'focusing' | 'break' | 'ready';
}

interface FocusRoomsViewProps {
  profile: UserProfile;
  xpTotal?: number;
  rooms: FocusRoomDetail[];
  silentPairs?: SilentStudyPairRecord[];
  goalContract?: ParentGoalContract | null;
  totalFocusedMinutes?: number;
  onCreateRoom: (odaAdi: string) => Promise<FocusRoomDetail | null>;
  onJoinRoom: (davetKodu: string) => Promise<FocusRoomDetail | null>;
  onModerateRoom: (
    odaId: number,
    targetUserId: number,
    action: 'approve' | 'reject' | 'mute' | 'unmute' | 'kick'
  ) => Promise<void>;
  onSendRoomMessage: (odaId: number, icerik: string, askAi: boolean) => Promise<void>;
  onReportMember: (odaId: number, hedefUserId: number, neden: string) => Promise<void>;
  onControlRoomTimer?: (
    odaId: number,
    action: 'start' | 'pause' | 'reset' | 'switch_phase',
    focusMinutes?: number,
    breakMinutes?: number
  ) => Promise<void>;
}

function formatClockMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function FocusRoomsView({
  profile,
  xpTotal = 140,
  rooms,
  silentPairs = [],
  goalContract = null,
  totalFocusedMinutes = 0,
  onCreateRoom,
  onJoinRoom,
  onModerateRoom,
  onSendRoomMessage,
  onReportMember,
  onControlRoomTimer,
}: FocusRoomsViewProps) {
  const { reduceMotion } = useThemeA11y();
  const [presencePeers, setPresencePeers] = useState<RoomPresencePeer[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number>(rooms[0]?.odaId ?? 0);
  const [newRoomName, setNewRoomName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [chatText, setChatText] = useState('');
  const [askAiFlag, setAskAiFlag] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [reportingMemberId, setReportingMemberId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('Uygunsuz mesaj / dikkat dağıtıcı davranış');
  const [localError, setLocalError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevRoomIdsRef = useRef<number[]>(rooms.map((r) => r.odaId));

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [isReporting, setIsReporting] = useState(false);
  const [moderatingKey, setModeratingKey] = useState<string | null>(null);
  const [controllingTimer, setControllingTimer] = useState(false);

  const createRoomLockRef = useRef(false);
  const joinRoomLockRef = useRef(false);
  const chatLockRef = useRef(false);
  const reportLockRef = useRef(false);
  const modLockRef = useRef(false);
  const timerLockRef = useRef(false);

  useEffect(() => {
    const prevIds = prevRoomIdsRef.current;
    const newlyAdded = rooms.find((r) => !prevIds.includes(r.odaId));
    if (newlyAdded) {
      setSelectedRoomId(newlyAdded.odaId);
    } else if (rooms.length > 0 && !rooms.some((r) => r.odaId === selectedRoomId)) {
      setSelectedRoomId(rooms[0].odaId);
    }
    prevRoomIdsRef.current = rooms.map((r) => r.odaId);
  }, [rooms, selectedRoomId]);

  useEffect(() => {
    if (!reportingMemberId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReportingMemberId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reportingMemberId]);

  const activeRoom =
    rooms.find((r) => r.odaId === selectedRoomId) ?? rooms[0] ?? null;

  useEffect(() => {
    if (activeRoom?.timer?.status !== 'running') return;
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [activeRoom?.odaId, activeRoom?.timer?.status, activeRoom?.timer?.phaseEndsAt]);

  // Gerçek zamanlı oda varlık (WebSocket + Supabase Realtime Presence fallback)
  useEffect(() => {
    if (!activeRoom) {
      setPresencePeers([]);
      return;
    }
    const myStatus: RoomPresencePeer['status'] =
      activeRoom.timer?.status === 'running'
        ? activeRoom.timer.phase === 'mola'
          ? 'break'
          : 'focusing'
        : 'ready';

    const mySelf: RoomPresencePeer = {
      userId: profile.id,
      name: profile.adSoyad,
      status: myStatus,
    };

    // WebSocket üzerinden anlık varlık bildirimi
    window.dispatchEvent(
      new CustomEvent('timecoach-ws-send', {
        detail: { type: 'room:presence', odaId: activeRoom.odaId, status: myStatus },
      })
    );

    const onWsEvent = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          type?: string;
          payload?: { odaId?: number; peers?: RoomPresencePeer[] };
        }>
      ).detail;
      if (
        detail?.type === 'room:presence_updated' &&
        Number(detail.payload?.odaId) === activeRoom.odaId &&
        Array.isArray(detail.payload?.peers)
      ) {
        const incoming = detail.payload.peers;
        setPresencePeers(incoming.length > 0 ? incoming : [mySelf]);
      }
    };
    window.addEventListener('timecoach-ws-event', onWsEvent);

    if (!supabase) {
      setPresencePeers([mySelf]);
      return () => {
        window.removeEventListener('timecoach-ws-event', onWsEvent);
      };
    }

    const channel = supabase.channel(`room:${activeRoom.odaId}`, {
      config: { presence: { key: String(profile.id) } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<RoomPresencePeer>();
        const list: RoomPresencePeer[] = [];
        for (const entries of Object.values(state)) {
          for (const item of entries) {
            if (typeof item.userId === 'number') {
              list.push(item);
            }
          }
        }
        setPresencePeers(list.length > 0 ? list : [mySelf]);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track(mySelf);
        }
      });

    return () => {
      window.removeEventListener('timecoach-ws-event', onWsEvent);
      void supabase?.removeChannel(channel);
    };
  }, [activeRoom?.odaId, activeRoom?.timer?.status, activeRoom?.timer?.phase, profile.adSoyad, profile.id]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (createRoomLockRef.current) return;
    setLocalError(null);
    if (newRoomName.trim().length < 2) {
      setLocalError('Oda adı en az 2 karakter olmalıdır.');
      return;
    }
    createRoomLockRef.current = true;
    setIsCreatingRoom(true);
    try {
      const created = await onCreateRoom(newRoomName.trim());
      if (created) {
        setSelectedRoomId(created.odaId);
      }
      setNewRoomName('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Oda oluşturulamadı.');
    } finally {
      createRoomLockRef.current = false;
      setIsCreatingRoom(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (joinRoomLockRef.current) return;
    setLocalError(null);
    if (!inviteCode.trim()) {
      setLocalError('Lütfen arkadaşından aldığın oda davet kodunu gir.');
      return;
    }
    joinRoomLockRef.current = true;
    setIsJoiningRoom(true);
    try {
      const joined = await onJoinRoom(inviteCode.trim());
      if (joined) {
        setSelectedRoomId(joined.odaId);
      }
      setInviteCode('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Odaya katılınamadı.');
    } finally {
      joinRoomLockRef.current = false;
      setIsJoiningRoom(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (chatLockRef.current || !activeRoom) return;
    setLocalError(null);
    if (!chatText.trim()) {
      setLocalError('Lütfen sohbete göndermek için bir mesaj yaz.');
      return;
    }
    chatLockRef.current = true;
    setIsSendingChat(true);
    try {
      await onSendRoomMessage(activeRoom.odaId, chatText.trim(), askAiFlag);
      setChatText('');
      setAskAiFlag(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      chatLockRef.current = false;
      setIsSendingChat(false);
    }
  };

  const handleModerate = async (
    odaId: number,
    targetUserId: number,
    action: 'approve' | 'reject' | 'mute' | 'unmute' | 'kick'
  ) => {
    if (modLockRef.current) return;
    const key = `${odaId}:${targetUserId}:${action}`;
    modLockRef.current = true;
    setModeratingKey(key);
    setLocalError(null);
    try {
      await onModerateRoom(odaId, targetUserId, action);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Moderasyon işlemi tamamlanamadı.');
    } finally {
      modLockRef.current = false;
      setModeratingKey(null);
    }
  };

  const handleReportSubmit = async () => {
    if (!activeRoom || !reportingMemberId || reportLockRef.current) return;
    setLocalError(null);
    if (reportReason.trim().length < 3) {
      setLocalError('Lütfen şikayet nedenini kısaca belirt.');
      return;
    }
    reportLockRef.current = true;
    setIsReporting(true);
    try {
      await onReportMember(activeRoom.odaId, reportingMemberId, reportReason.trim());
      setReportingMemberId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Şikayet bildirimi gönderilemedi.');
    } finally {
      reportLockRef.current = false;
      setIsReporting(false);
    }
  };

  const handleRoomTimerAction = async (
    odaId: number,
    action: 'start' | 'pause' | 'reset' | 'switch_phase'
  ) => {
    if (!onControlRoomTimer || timerLockRef.current) return;
    timerLockRef.current = true;
    setControllingTimer(true);
    setNowMs(Date.now());
    try {
      await onControlRoomTimer(odaId, action);
    } finally {
      timerLockRef.current = false;
      setControllingTimer(false);
    }
  };

  const copyInviteCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const isHost = activeRoom?.myRole === 'kurucu';
  const pendingMembers =
    activeRoom?.members.filter((m) => m.onayDurumu === 'bekliyor') ?? [];
  const approvedMembers =
    activeRoom?.members.filter((m) => m.onayDurumu === 'onaylandi') ?? [];
  const myMember = activeRoom?.members.find((m) => m.userId === profile.id);

  const mySilentPairs = silentPairs.filter(
    (p) =>
      p.studentIds.includes(profile.id) ||
      p.studentNames.some(
        (n) => n.toLocaleLowerCase('tr-TR') === profile.adSoyad.toLocaleLowerCase('tr-TR')
      )
  );

  return (
    <div className="space-y-6">
      <ContractRewardBar
        goalContract={goalContract}
        totalFocusedMinutes={totalFocusedMinutes}
        gunlukHedefDk={profile.gunlukHedefDk}
        compact
      />

      {mySilentPairs.length > 0 && (
        <section
          aria-label="Öğretmen atamalı sessiz çalışma ikilisi"
          data-testid="student-silent-pair-banner"
          className="tc-glass-panel rounded-2xl border border-sky-300/80 p-5 space-y-3 dark:border-sky-500/35"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <VolumeX className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Öğretmen Atamalı Sessiz Çalışma İkilin
            </h2>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Sohbet kapalı · Ortak Pomodoro odası
            </span>
          </div>
          <div className="space-y-2">
            {mySilentPairs.map((pair) => (
              <div
                key={pair.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/85 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1f2633] dark:bg-[#07090d]"
              >
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {pair.dersAdi} · {pair.konu}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Eşleşme: {pair.studentNames.join(' & ')} · {pair.durationMin} dk · Oda Kodu:{' '}
                    <span className="font-mono-tabular font-bold">{pair.roomCode}</span>
                  </p>
                </div>
                <GlassActionButton
                  type="button"
                  variant="sky"
                  size="sm"
                  disabled={!pair.roomCode}
                  data-testid={`join-silent-pair-btn-${pair.id}`}
                  onClick={() => {
                    if (pair.roomCode) void onJoinRoom(pair.roomCode);
                  }}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Sessiz İkili Odasına Katıl
                </GlassActionButton>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Oda Kur / Davet Kodu ile Katıl */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleCreate}
          noValidate
          className="tc-glass-panel rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Yeni Sosyal Odak Odası Kur
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Arkadaşlarınla birlikte sessiz odaklan ve sohbetten @ai ile AI Katılımcıya soru sor.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <label htmlFor="new-room-name" className="sr-only">
              Odak odası adı
            </label>
            <input
              id="new-room-name"
              type="text"
              value={newRoomName}
              onChange={(e) => {
                setNewRoomName(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="Örn: YKS Akşam Sayısal Odası"
              className="w-full sm:flex-1 rounded-full border border-slate-300 bg-white/85 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d]/85 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
            />
            <GlassActionButton
              type="submit"
              variant="sky"
              size="md"
              disabled={isCreatingRoom}
            >
              {isCreatingRoom ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isCreatingRoom ? 'Kuruluyor...' : 'Oda Kur'}
            </GlassActionButton>
          </div>
        </form>

        <form
          onSubmit={handleJoin}
          noValidate
          className="tc-glass-panel rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Davet Kodu ile Odaya Katıl
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Güvenlik gereği davet koduyla katılan üyeler oda kurucusu onayladıktan sonra sohbete katılabilir.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <label htmlFor="join-room-code" className="sr-only">
              Oda davet kodu
            </label>
            <input
              id="join-room-code"
              type="text"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value.toUpperCase());
                if (localError) setLocalError(null);
              }}
              placeholder="Örn: ODA-A7K9M2"
              className="w-full sm:flex-1 rounded-full border border-slate-300 bg-white/85 px-3.5 py-2 font-mono-tabular text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d]/85 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
            />
            <GlassActionButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isJoiningRoom}
            >
              {isJoiningRoom ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isJoiningRoom ? 'Katılınıyor...' : 'Katıl'}
            </GlassActionButton>
          </div>
        </form>
      </div>

      {localError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
        >
          {localError}
        </div>
      )}

      {/* Odalar Listesi + Aktif Oda Paneli */}
      {rooms.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#0d1017] dark:text-slate-400">
          Henüz dahil olduğun bir sosyal odak odası yok. Yukarıdan yeni bir oda kurabilir veya arkadaşının davet koduyla katılabilirsin.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Sol: Odalar listesi & Üye Moderasyonu */}
          <div className="space-y-4 lg:col-span-5">
            <div className="tc-glass-panel rounded-2xl p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Odalarım ({rooms.length})</p>
              <div className="space-y-2">
                {rooms.map((room) => {
                  const selected = activeRoom?.odaId === room.odaId;
                  return (
                    <GlassInteractiveButton
                      key={room.odaId}
                      isActive={selected}
                      activeLayoutId="focus-room-selector"
                      activePillClassName="border border-sky-600 bg-sky-50/70 dark:border-sky-500/70 dark:bg-[#102538]"
                      contentClassName="relative z-10 w-full text-left"
                      onClick={() => setSelectedRoomId(room.odaId)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors min-h-[44px] ${
                        selected
                          ? 'border-sky-600 dark:border-sky-500/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d] dark:hover:border-[#2e384d]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {room.odaAdi}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {room.members.filter((m) => m.onayDurumu === 'onaylandi').length} üye
                        </span>
                      </div>
                      <p className="mt-1 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        Kod: {room.davetKodu} ·{' '}
                        {room.myRole === 'kurucu' ? 'Kurucu' : room.myStatus === 'bekliyor' ? 'Onay Bekliyor' : 'Üye'}
                      </p>
                    </GlassInteractiveButton>
                  );
                })}
              </div>
            </div>

            {activeRoom && (
              <div className="tc-glass-panel rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#1f2633]">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">Davet Kodu ve Güvenlik</p>
                    <p className="font-mono-tabular text-sm font-bold text-sky-700 dark:text-sky-400">
                      {activeRoom.davetKodu}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <QrInviteButton kind="room" code={activeRoom.davetKodu} />
                    <GlassActionButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => copyInviteCode(activeRoom.davetKodu)}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {copiedCode === activeRoom.davetKodu ? 'Kopyalandı' : 'Kopyala'}
                    </GlassActionButton>
                  </div>
                </div>

                <StudyBuddyCard userUid={String(activeRoom.odaId)} />

                <TeamFocusMarathonCard
                  scopeKey={`room_${activeRoom.odaId}`}
                  teamName={activeRoom.odaAdi}
                  completedMinutes={
                    activeRoom.timer
                      ? Math.max(
                          0,
                          Math.round(
                            (activeRoom.timer.focusMinutes || 25) *
                              Math.max(1, activeRoom.timer.activeParticipantCount || approvedMembers.length)
                          )
                        )
                      : 0
                  }
                  canEditGoal={isHost}
                />

                {/* Kurucu onay kuyruğu */}
                {isHost && pendingMembers.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
                    <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      Onay Bekleyen Katılım İstekleri ({pendingMembers.length})
                    </p>
                    {pendingMembers.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-white px-2.5 py-2 text-xs dark:border dark:border-[#252d3d] dark:bg-[#07090d]"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">{m.adSoyad}</span>
                        <div className="flex gap-1.5">
                          <GlassActionButton
                            type="button"
                            variant="emerald"
                            size="xs"
                            disabled={moderatingKey !== null}
                            onClick={() =>
                              void handleModerate(activeRoom.odaId, m.userId, 'approve')
                            }
                            aria-label={`${m.adSoyad} isteğini onayla`}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Onayla
                          </GlassActionButton>
                          <GlassActionButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            disabled={moderatingKey !== null}
                            onClick={() =>
                              void handleModerate(activeRoom.odaId, m.userId, 'reject')
                            }
                            aria-label={`${m.adSoyad} isteğini reddet`}
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                            Reddet
                          </GlassActionButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Üye listesi ve moderasyon / şikayet */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Onaylı Oda Üyeleri ({approvedMembers.length})
                  </p>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
                    {approvedMembers.map((member) => {
                      const roomTimerForMember = activeRoom.timer ?? {
                        odaId: activeRoom.odaId,
                        phase: 'odak' as const,
                        status: 'paused' as const,
                        focusMinutes: 50,
                        breakMinutes: 10,
                        phaseEndsAt: null,
                        remainingSecondsOnPause: 50 * 60,
                        startedByName: null,
                        activeParticipantCount: approvedMembers.length,
                        updatedAt: new Date().toISOString(),
                      };
                      const remainingMemberSec = computeSyncedRoomRemainingSeconds(roomTimerForMember, nowMs);
                      const realElapsedMin = Math.max(
                        1,
                        Math.floor(
                          ((roomTimerForMember.phase === 'odak'
                            ? roomTimerForMember.focusMinutes
                            : roomTimerForMember.breakMinutes) *
                            60 -
                            remainingMemberSec) /
                            60
                        ) + 1
                      );
                      const presenceMatch = presencePeers.find((p) => p.userId === member.userId);
                      const isOnlinePresence = Boolean(presenceMatch) || member.userId === profile.id;
                      const memberBadge =
                        roomTimerForMember.status === 'running'
                          ? roomTimerForMember.phase === 'mola'
                            ? 'Ortak Molada'
                            : isOnlinePresence
                            ? `${realElapsedMin}. dk · Çevrimiçi Odakta`
                            : 'Senkronize'
                          : isOnlinePresence
                          ? 'Çevrimiçi Hazır'
                          : 'Odada Kayıtlı';

                      return (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs dark:bg-[#07090d]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900 dark:text-white">{member.adSoyad}</span>
                          {member.rol === 'kurucu' && (
                            <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                              · Kurucu
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              roomTimerForMember.status === 'running' && isOnlinePresence
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-[#11161f] dark:text-slate-300'
                            }`}
                          >
                            {memberBadge}
                          </span>
                          {member.susturulduMu && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              · Susturuldu
                            </span>
                          )}
                        </div>

                        {member.userId !== profile.id && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isHost && (
                              <>
                                <GlassActionButton
                                  type="button"
                                  variant="secondary"
                                  size="xs"
                                  disabled={moderatingKey !== null}
                                  title={member.susturulduMu ? 'Susturmayı Kaldır' : 'Sustur'}
                                  onClick={() =>
                                    void handleModerate(
                                      activeRoom.odaId,
                                      member.userId,
                                      member.susturulduMu ? 'unmute' : 'mute'
                                    )
                                  }
                                >
                                  <VolumeX className="h-3 w-3" aria-hidden="true" />
                                  {member.susturulduMu ? 'Aç' : 'Sustur'}
                                </GlassActionButton>
                                <GlassActionButton
                                  type="button"
                                  variant="danger"
                                  size="xs"
                                  disabled={moderatingKey !== null}
                                  title="Odadan Çıkar"
                                  onClick={() =>
                                    void handleModerate(activeRoom.odaId, member.userId, 'kick')
                                  }
                                >
                                  <UserMinus className="h-3 w-3" aria-hidden="true" />
                                  Çıkar
                                </GlassActionButton>
                              </>
                            )}
                            <GlassActionButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() => setReportingMemberId(member.userId)}
                            >
                              <Flag className="h-3 w-3" aria-hidden="true" />
                              Şikayet Et
                            </GlassActionButton>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>

                {reportingMemberId && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2 text-xs dark:border-red-900/70 dark:bg-red-950/35">
                    <p className="font-semibold text-red-900 dark:text-red-200">Güvenlik Şikayeti Bildir</p>
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => {
                        setReportReason(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      className="w-full rounded border border-red-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-red-900/70 dark:bg-[#07090d] dark:text-slate-100 min-h-[40px]"
                    />
                    <div className="flex justify-end gap-2">
                      <GlassActionButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setReportingMemberId(null)}
                      >
                        Vazgeç
                      </GlassActionButton>
                      <GlassActionButton
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={isReporting}
                        onClick={() => void handleReportSubmit()}
                      >
                        {isReporting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {isReporting ? 'Bildiriliyor...' : 'Bildir'}
                      </GlassActionButton>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    Lise Güvenliği: Odalara yalnızca kurucu onayıyla girilir; kurucu üyeleri susturabilir veya çıkarabilir, herkes uygunsuz mesajı şikayet edebilir.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Sağ: Canlı Oda Sohbeti + AI Katılımcı */}
          {activeRoom && (
            <div className="tc-glass-panel flex flex-col rounded-2xl overflow-hidden lg:col-span-7">
              <div className="h-[2px] w-full bg-sky-500" />
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {activeRoom.odaAdi} · Oda Sohbeti
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  AI Katılımcı Aktif
                </span>
              </div>

              {activeRoom.myStatus === 'bekliyor' ? (
                <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-300">
                  Bu odaya katılım isteğin gönderildi. Oda kurucusu onayladığında canlı sohbete ve ortak odak akışına erişebileceksin.
                </div>
              ) : (
                <>
                  {/* Senkron Sanal Kütüphane Pomodoro Zamanlayıcısı */}
                  {(() => {
                    const roomTimer = activeRoom.timer ?? {
                      odaId: activeRoom.odaId,
                      phase: 'odak' as const,
                      status: 'paused' as const,
                      focusMinutes: 50,
                      breakMinutes: 10,
                      phaseEndsAt: null,
                      remainingSecondsOnPause: 50 * 60,
                      startedByName: null,
                      activeParticipantCount: approvedMembers.length,
                      updatedAt: new Date().toISOString(),
                    };
                    const remainingSec = computeSyncedRoomRemainingSeconds(roomTimer, nowMs);
                    const isRunning = roomTimer.status === 'running';
                    const liveOnlineCount = Math.max(
                      1,
                      presencePeers.length > 0 ? presencePeers.length : approvedMembers.length
                    );
                    const activeFocusUsers = isRunning ? liveOnlineCount : 0;
                    const socialSync = computeRoomSocialSyncState({
                      timer: roomTimer,
                      approvedMembers,
                      currentUserId: profile.id,
                      messageCount: activeRoom.messages.length,
                      nowMs,
                    });

                    return (
                      <div className="border-b border-slate-200 bg-[#0F172A] px-5 py-4 text-white space-y-3 dark:border-[#1f2633]">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                                Sanal Kütüphane · Senkron Pomodoro
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  roomTimer.phase === 'odak'
                                    ? 'bg-sky-700 text-white'
                                    : 'bg-emerald-700 text-white'
                                }`}
                              >
                                {roomTimer.phase === 'odak'
                                  ? `Odak Turu (${roomTimer.focusMinutes} dk)`
                                  : `Mola Turu (${roomTimer.breakMinutes} dk)`}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300">
                              Odada Şu An Odakta:{' '}
                              <strong className="text-white">{activeFocusUsers} kişi</strong> ·{' '}
                              {approvedMembers.length} onaylı üye senkronize
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              aria-live="polite"
                              className="font-mono-tabular text-2xl font-bold tracking-tight text-white"
                            >
                              {formatClockMmSs(remainingSec)}
                            </span>

                            {onControlRoomTimer && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <GlassActionButton
                                  type="button"
                                  variant="sky"
                                  size="sm"
                                  disabled={controllingTimer}
                                  onClick={() =>
                                    void handleRoomTimerAction(
                                      activeRoom.odaId,
                                      isRunning ? 'pause' : 'start'
                                    )
                                  }
                                >
                                  {isRunning ? (
                                    <>
                                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                                      Duraklat
                                    </>
                                  ) : (
                                    <>
                                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                      Başlat
                                    </>
                                  )}
                                </GlassActionButton>
                                <GlassActionButton
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={controllingTimer}
                                  onClick={() => void handleRoomTimerAction(activeRoom.odaId, 'reset')}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Sıfırla
                                </GlassActionButton>
                                <GlassActionButton
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={controllingTimer}
                                  onClick={() =>
                                    void handleRoomTimerAction(activeRoom.odaId, 'switch_phase')
                                  }
                                >
                                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                  {roomTimer.phase === 'odak' ? 'Molaya Geç' : 'Odağa Geç'}
                                </GlassActionButton>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 5.4 Gerçek Zamanlı Presence & Sosyal Senkronizasyon Rozetleri */}
                        <div className="space-y-2 border-t border-slate-700/80 pt-3">
                          {presencePeers.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {presencePeers.map((peer) => (
                                <span
                                  key={peer.userId}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] text-slate-200"
                                >
                                  <Flame
                                    className={`h-3 w-3 shrink-0 ${
                                      peer.status === 'focusing' ? 'text-amber-400' : 'text-sky-400'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {peer.name} ·{' '}
                                    {peer.status === 'focusing'
                                      ? `${socialSync.elapsedFocusMinutes}. dk Odakta`
                                      : peer.status === 'break'
                                      ? 'Ortak Molada'
                                      : 'Odada Çevrimiçi'}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}

                          {socialSync.earnedBadges.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
                                Sosyal Senkron Rozetleri:
                              </span>
                              {socialSync.earnedBadges.map((badge) => (
                                <span
                                  key={badge.id}
                                  title={badge.description}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                    badge.tone === 'emerald'
                                      ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                                      : badge.tone === 'amber'
                                      ? 'border-amber-500/40 bg-amber-950/60 text-amber-200'
                                      : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
                                  }`}
                                >
                                  <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {badge.title}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 00:00 Ortak Odak Turu Kutlama Banner'ı (prefers-reduced-motion ve Hareketi Azalt uyumlu) */}
                        {socialSync.isRoundCompleted && (
                          <div
                            role="status"
                            aria-live="polite"
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/50 bg-emerald-950/80 px-4 py-3 text-xs text-emerald-100 ${
                              reduceMotion ? '' : 'motion-safe:animate-pulse'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Sparkles className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                              <span>
                                <strong>Tebrikler! 00:00 Ortak Odak Turu Tamamlandı.</strong> Tüm aktif katılımcılar {roomTimer.focusMinutes} dk odak hedefini birlikte bitirdi.
                              </span>
                            </div>
                            {onControlRoomTimer && (
                              <GlassActionButton
                                type="button"
                                variant="emerald"
                                size="sm"
                                disabled={controllingTimer}
                                onClick={() =>
                                  void handleRoomTimerAction(activeRoom.odaId, 'switch_phase')
                                }
                              >
                                Ortak Molaya Geç
                              </GlassActionButton>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex-1 max-h-96 overflow-y-auto bg-slate-50/70 p-5 space-y-3 dark:bg-[#07090d]">
                    {activeRoom.messages.map((msg) => {
                      const isAi = msg.gonderenTipi === 'ai' || msg.gonderenTipi === 'sistem';
                      const isMe = msg.userId === profile.id;
                      return (
                        <div
                          key={msg.mesajId}
                          className={`rounded-xl px-4 py-3 text-xs ${
                            isAi
                              ? 'border border-sky-200 bg-sky-50/80 text-sky-950 dark:border-sky-500/30 dark:bg-sky-950/25 dark:text-sky-100'
                              : isMe
                              ? 'ml-4 sm:ml-10 bg-sky-800 text-white'
                              : 'mr-4 sm:mr-10 border border-slate-200 bg-white text-slate-900 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-semibold">{msg.gonderenAd}</span>
                            <span className="font-mono-tabular opacity-80">
                              {formatTime24h(msg.createdAt)}
                            </span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{msg.icerik}</p>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={handleSendChat}
                    noValidate
                    className="border-t border-slate-200 bg-white p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#11161f]"
                  >
                    {myMember?.susturulduMu ? (
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Oda kurucusu tarafından geçici olarak susturuldun; sessizce odaklanmaya devam edebilirsin.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={askAiFlag}
                              onChange={(e) => setAskAiFlag(e.target.checked)}
                              className="rounded border-slate-300 accent-sky-600 dark:border-[#252d3d]"
                            />
                            AI Katılımcı da yanıtlasın (veya mesaj başına <code className="font-mono-tabular">@ai</code> yaz)
                          </label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <label htmlFor="room-chat-input" className="sr-only">
                            Oda sohbet mesajı
                          </label>
                          <input
                            id="room-chat-input"
                            type="text"
                            value={chatText}
                            onChange={(e) => {
                              setChatText(e.target.value);
                              if (localError) setLocalError(null);
                            }}
                            placeholder="Örn: @ai İntegralde değişken değiştirme kuralını kısaca özetler misin?"
                            className="w-full sm:flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 min-h-[40px]"
                          />
                          <GlassActionButton
                            type="submit"
                            variant="sky"
                            size="md"
                            disabled={isSendingChat || !chatText.trim()}
                          >
                            {isSendingChat ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isSendingChat ? 'Gönderiliyor...' : 'Gönder'}
                          </GlassActionButton>
                        </div>
                      </>
                    )}
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Haftalık XP Ligi (Altın / Gümüş / Bronz) */}
      {(() => {
        const leagueEntries = getWeeklyXpLeague({
          uid: String(profile.id),
          fullName: profile.adSoyad,
          currentXp: xpTotal,
        });
        return (
          <section
            aria-label="Haftalık XP Ligi"
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Haftalık XP Ligi
                </h2>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-sky-800 dark:text-sky-300">
                Bakiyen: {xpTotal} XP
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {leagueEntries.map((entry, idx) => {
                const tierCls =
                  entry.tier === 'Altın'
                    ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200'
                    : entry.tier === 'Gümüş'
                    ? 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-500/40 dark:bg-slate-800/60 dark:text-slate-200'
                    : 'border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-500/40 dark:bg-orange-950/35 dark:text-orange-200';
                return (
                  <div
                    key={entry.userId}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      entry.isCurrentUser
                        ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-[#102538]'
                        : 'border-slate-200 bg-slate-50/50 dark:border-[#1f2633] dark:bg-[#07090d]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular font-bold text-slate-500 dark:text-slate-400">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {entry.fullName}
                        {entry.isCurrentUser ? ' (Sen)' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${tierCls}`}>
                        {entry.tier}
                      </span>
                      <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                        {entry.weeklyXp} XP
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
