// src/hooks/useTimeCoach.ts
// Kapsamlı durum kancası: WebSocket canlı bildirimleri, A1-A3 (1-12+Mezun, Supabase auth yönetimi,
// veli odak onayı), B1-B5 (test, rehber, NVIDIA dinamik model, EVREN, sihirbaz),
// C1-C3 (odak soru sorma, 25 hazır mesaj, birleşik AI Koç sohbeti) ve D1-D4 (sosyal odalar, sesler, sınıf grupları).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  fetchSupabaseAuthSettings,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import type {
  AcademicToolkitState,
  AiModelOption,
  AiProviderName,
  ApiConnectionInfo,
  AssignmentAiReviewResult,
  ClassAssignmentSubmission,
  ClassGroupSummary,
  CoachFeedback,
  CoachLog,
  CurriculumTopicStatus,
  ExamCalendarEvent,
  FocusApprovalRequest,
  FocusRoomDetail,
  FocusSession,
  FocusSoundType,
  GuideMessage,
  MiniQuizResult,
  MistakeReason,
  ParentGoalContract,
  ParentLinkInvite,
  ParentStudentSummary,
  PresetMessage,
  RoomTimerState,
  ScheduleOperation,
  StudyBlock,
  TeacherPilotStats,
  TrialExamType,
  UserProfile,
  UserRole,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach';
import { AI_PROVIDER_CATALOG, PRESET_MESSAGES_100 } from '../utils/aiCatalog';
import {
  advanceMistakeReviewStage,
  buildSmartBoostFromAcademicState,
  buildSpacedReviewBlockDraft,
  buildTrialExamRecord,
  createMistakeCard,
} from '../utils/academicFeatures';
import {
  buildDemoAcademicState,
  buildDemoClassAnnouncements,
  buildDemoRoomTimer,
} from '../utils/academicSeed';
import {
  createDemoState,
  createInitialDemoSnapshot,
  DEFAULT_AVAILABILITY,
} from '../utils/demoSeed';
import { buildCoachRecoveryBlock, generateWeeklySchedule } from '../utils/planner';
import { analyzeLast7Days } from '../utils/coach';
import { applyScheduleOperations } from '../utils/guide';
import { buildKvkkExportPayload } from '../utils/security';
import {
  applyFocusApprovalAtomic,
  unlinkStudentFromParentState,
} from '../utils/parentSync';
import {
  clearDemoParentInvites,
  createDemoParentInviteRecord,
  loadDemoParentInvites,
  redeemDemoParentInviteRecord,
  saveDemoParentInvite,
  writeDemoParentInvites,
} from '../utils/parentLinkCodes';
import { validateTeacherGradeInput } from '../utils/gradingValidation';
import {
  ACTIVE_DEMO_SESSION_STORAGE_KEY,
  clearStoredDemoSession,
  readStoredDemoSession,
  writeStoredDemoSession,
} from '../utils/phase3Features';

import { useNotifications } from './useNotifications';

export type AuthMode = 'loading' | 'unauthenticated' | 'supabase' | 'demo';

const DEMO_STORAGE_KEY = 'timecoach_demo_state_v3';
const ACADEMIC_STORAGE_PREFIX = 'timecoach_academic_v1_';
const PENDING_REG_STORAGE_KEY = 'timecoach_pending_reg_v1';

const EMPTY_ACADEMIC_STATE: AcademicToolkitState = {
  trialExams: [],
  mistakeCards: [],
  curriculumStatus: {},
  examEvents: [],
  hedefNet: null,
};

interface StoredDemoState {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  coachLogs: CoachLog[];
  linkedStudents: ParentStudentSummary[];
  teacherStats?: TeacherPilotStats | null;
  focusRooms?: FocusRoomDetail[];
  classGroups?: ClassGroupSummary[];
  pendingFocusApprovals?: FocusApprovalRequest[];
  approvalHistory?: FocusApprovalRequest[];
}

interface PendingRegistrationContext {
  rol: UserRole;
  sinifDuzeyi?: string;
  adSoyad?: string;
  telefon?: string;
}

function formatSupabaseAuthError(err: unknown, providerHint?: string): string {
  const message = err instanceof Error ? err.message : String(err ?? '');
  const lower = message.toLowerCase();
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'Bu e-posta adresi zaten kayıtlı. Giriş Yap sekmesini deneyin.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'E-posta veya şifre hatalı görünüyor.';
  }
  if (lower.includes('email not confirmed')) {
    return 'E-posta adresiniz henüz doğrulanmamış. Lütfen gelen kutunuzu kontrol edin.';
  }
  if (lower.includes('password') && (lower.includes('6') || lower.includes('short'))) {
    return 'Şifreniz en az 6 karakter olmalıdır.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    const label = providerHint || 'İlgili giriş sağlayıcısı';
    return `${label} henüz Supabase projesinde etkinleştirilmemiş (Authentication → Providers sekmesinden açın).`;
  }
  if (lower.includes('redirect') || lower.includes('url')) {
    return `Yönlendirme URL'i Supabase Yetkili URL listesinde olmayabilir (Authentication → URL Configuration bölümünden bu sitenin adresini ekleyin).`;
  }
  return message || 'Giriş sırasında bir hata oluştu.';
}

export function useTimeCoach() {
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [blocks, setBlocks] = useState<StudyBlock[]>([]);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [coachLogs, setCoachLogs] = useState<CoachLog[]>([]);
  const [apiConnections, setApiConnections] = useState<ApiConnectionInfo[]>([]);
  const [demoRawApiKey, setDemoRawApiKey] = useState<string | null>(null);
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(false);
  const [autoSeededServerGemini, setAutoSeededServerGemini] = useState(false);
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);
  const [nvidiaModels, setNvidiaModels] = useState<AiModelOption[]>(
    AI_PROVIDER_CATALOG.nvidia.models
  );

  const [hasLinkedParent, setHasLinkedParent] = useState(false);
  const [pendingFocusApprovals, setPendingFocusApprovals] = useState<FocusApprovalRequest[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<FocusApprovalRequest[]>([]);
  const [parentInvite, setParentInvite] = useState<ParentLinkInvite | null>(null);
  const [approvedParents, setApprovedParents] = useState<
    Array<{ baglantiId: number; veliAdSoyad: string; veliEmail: string; olusturulmaTarihi: string }>
  >([]);
  const [linkedStudents, setLinkedStudents] = useState<ParentStudentSummary[]>([]);
  const [teacherStats, setTeacherStats] = useState<TeacherPilotStats | null>(null);
  const [guideMessages, setGuideMessages] = useState<GuideMessage[]>([]);
  const [presetMessages, setPresetMessages] = useState<PresetMessage[]>(PRESET_MESSAGES_100);

  const [focusRooms, setFocusRooms] = useState<FocusRoomDetail[]>([]);
  const [classGroups, setClassGroups] = useState<ClassGroupSummary[]>([]);
  const [academicState, setAcademicState] = useState<AcademicToolkitState>(EMPTY_ACADEMIC_STATE);
  const [goalContract, setGoalContract] = useState<ParentGoalContract | null>(null);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);

  const [isBusy, setIsBusy] = useState(false);
  const {
    statusNotice,
    errorMessage,
    setStatusNotice,
    setErrorMessage,
    clearNotice,
    clearError,
    clearAllNotifications,
  } = useNotifications();

  const pendingRegRef = useRef<PendingRegistrationContext | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const skipNextDemoPersistRef = useRef(false);
  const academicSyncTimerRef = useRef<number | null>(null);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      let token = supabaseSession?.access_token ?? null;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          token = data.session.access_token;
        }
      }
      if (!token) {
        throw new Error('Oturum bulunamadı.');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Sunucu hatası (${res.status})`);
      }
      return data;
    },
    [supabaseSession]
  );

  // 25 hazır mesajı ve sunucu Gemini durumunu çek (API anahtarı gerekmez)
  useEffect(() => {
    fetch('/api/presets')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.presets) && d.presets.length > 0) {
          setPresetMessages(d.presets);
        }
      })
      .catch(() => {
        // Yerleşik 25 mesaj yedeği kullanılır
      });

    fetch('/api/live-coach/status')
      .then((r) => r.json())
      .then((d) => {
        setServerGeminiConfigured(Boolean(d?.serverGeminiConfigured));
      })
      .catch(() => {
        setServerGeminiConfigured(false);
      });
  }, []);

  // Demo verisini localStorage'a kaydet (API anahtarı hariç)
  useEffect(() => {
    if (authMode === 'demo' && profile) {
      if (skipNextDemoPersistRef.current) {
        skipNextDemoPersistRef.current = false;
        return;
      }
      try {
        const payload: StoredDemoState = {
          profile,
          blocks,
          sessions,
          coachLogs,
          linkedStudents,
          teacherStats,
          focusRooms,
          classGroups,
          pendingFocusApprovals,
          approvalHistory,
        };
        window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // sessiz geç
      }
    }
  }, [
    authMode,
    profile,
    blocks,
    sessions,
    coachLogs,
    linkedStudents,
    teacherStats,
    focusRooms,
    classGroups,
    pendingFocusApprovals,
    approvalHistory,
  ]);

  // Öğrenci akademik araç setini kullanıcı bazlı kalıcı depolamada tut (Deneme, Yanlış Kutusu, Müfredat, Sınav Takvimi)
  useEffect(() => {
    if (!profile?.uid || profile.rol !== 'ogrenci') return;
    if (authMode === 'supabase') return;
    const key = `${ACADEMIC_STORAGE_PREFIX}${profile.uid}`;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AcademicToolkitState>;
        setAcademicState({
          trialExams: Array.isArray(parsed.trialExams) ? parsed.trialExams : [],
          mistakeCards: Array.isArray(parsed.mistakeCards) ? parsed.mistakeCards : [],
          curriculumStatus:
            parsed.curriculumStatus && typeof parsed.curriculumStatus === 'object'
              ? parsed.curriculumStatus
              : {},
          examEvents: Array.isArray(parsed.examEvents) ? parsed.examEvents : [],
          hedefNet: parsed.hedefNet !== undefined ? parsed.hedefNet : null,
        });
      } else {
        const seeded = buildDemoAcademicState();
        setAcademicState(seeded);
        window.localStorage.setItem(key, JSON.stringify(seeded));
      }
    } catch {
      setAcademicState(buildDemoAcademicState());
    }
  }, [authMode, profile?.uid, profile?.rol]);

  const persistAcademicState = useCallback(
    (updater: (prev: AcademicToolkitState) => AcademicToolkitState) => {
      setAcademicState((prev) => {
        const next = updater(prev);
        if (profile?.uid && profile.rol === 'ogrenci') {
          try {
            window.localStorage.setItem(
              `${ACADEMIC_STORAGE_PREFIX}${profile.uid}`,
              JSON.stringify(next)
            );
          } catch {
            // depolama kapalıysa bellek durumunu koru
          }
          if (authMode === 'supabase') {
            if (academicSyncTimerRef.current !== null) {
              window.clearTimeout(academicSyncTimerRef.current);
            }
            academicSyncTimerRef.current = window.setTimeout(() => {
              void authFetch('/api/academic/state', {
                method: 'PUT',
                body: JSON.stringify({ academicState: next }),
              }).catch(() => undefined);
            }, 350);
          }
        }
        return next;
      });
    },
    [authFetch, authMode, profile?.uid, profile?.rol]
  );

  const enterDemoMode = useCallback(
    (role: UserRole = 'ogrenci', sinifDuzeyi?: string) => {
      const initial = createInitialDemoSnapshot(role);
      let demo = {
        profile: initial.profile,
        blocks: initial.blocks,
        sessions: initial.sessions,
        coachLogs: initial.coachLogs,
        linkedStudents: initial.linkedStudents,
        teacherStats: initial.teacherStats,
      };
      let restoredStored: StoredDemoState | null = null;
      try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredDemoState;
          if (parsed?.profile?.rol === role && Array.isArray(parsed.blocks)) {
            restoredStored = parsed;
            demo = {
              ...demo,
              profile: parsed.profile,
              blocks: parsed.blocks,
              sessions: Array.isArray(parsed.sessions) ? parsed.sessions : demo.sessions,
              coachLogs: Array.isArray(parsed.coachLogs) ? parsed.coachLogs : demo.coachLogs,
              linkedStudents: Array.isArray(parsed.linkedStudents)
                ? parsed.linkedStudents
                : demo.linkedStudents,
              teacherStats: parsed.teacherStats ?? demo.teacherStats,
            };
          }
        }
      } catch {
        // varsayılan demo
      }
      if (sinifDuzeyi && demo.profile.rol === 'ogrenci') {
        demo.profile = { ...demo.profile, sinifDuzeyi };
      }
      demo.profile = {
        ...demo.profile,
        kvkkOnayTarihi: demo.profile.kvkkOnayTarihi ?? new Date().toISOString(),
      };
      skipNextDemoPersistRef.current = false;
      setProfile(demo.profile);
      setBlocks(demo.blocks);
      setSessions(demo.sessions);
      setCoachLogs(demo.coachLogs);
      setLinkedStudents(demo.linkedStudents);
      setTeacherStats(demo.teacherStats);
      setApiConnections([]);
      setDemoRawApiKey(null);
      setAutoSeededServerGemini(false);
      setLastModelUsed(null);
      setHasLinkedParent(initial.hasLinkedParent);
      setPendingFocusApprovals(
        Array.isArray(restoredStored?.pendingFocusApprovals)
          ? restoredStored.pendingFocusApprovals
          : initial.pendingFocusApprovals
      );
      setApprovalHistory(
        Array.isArray(restoredStored?.approvalHistory)
          ? restoredStored.approvalHistory
          : initial.approvalHistory
      );
      setParentInvite(initial.parentInvite);
      setApprovedParents(initial.approvedParents);
      setGuideMessages(initial.guideMessages);
      setGoalContract(initial.goalContract);
      setFocusRooms(
        Array.isArray(restoredStored?.focusRooms)
          ? restoredStored.focusRooms
          : initial.focusRooms
      );
      setClassGroups(
        Array.isArray(restoredStored?.classGroups)
          ? restoredStored.classGroups
          : initial.classGroups
      );
      writeStoredDemoSession({
        authMode: 'demo',
        role,
        sinifDuzeyi: demo.profile.sinifDuzeyi,
      });
      setAuthMode('demo');
      clearAllNotifications();
    },
    [clearAllNotifications]
  );

  // Çoklu sekme senkronizasyonu (storage olayı)
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACTIVE_DEMO_SESSION_STORAGE_KEY) {
        if (!event.newValue) {
          if (authMode === 'demo') {
            setProfile(null);
            setBlocks([]);
            setSessions([]);
            setCoachLogs([]);
            setApiConnections([]);
            setDemoRawApiKey(null);
            setLinkedStudents([]);
            setTeacherStats(null);
            setGuideMessages([]);
            setPendingFocusApprovals([]);
            setApprovalHistory([]);
            setFocusRooms([]);
            setClassGroups([]);
            setAuthMode('unauthenticated');
          }
          return;
        }
        const restored = readStoredDemoSession();
        if (restored && authMode === 'unauthenticated') {
          enterDemoMode(restored.role, restored.sinifDuzeyi);
        }
        return;
      }

      if (event.key === DEMO_STORAGE_KEY && event.newValue && authMode === 'demo') {
        try {
          const parsed = JSON.parse(event.newValue) as StoredDemoState;
          if (parsed?.profile && Array.isArray(parsed.blocks)) {
            skipNextDemoPersistRef.current = true;
            setProfile(parsed.profile);
            setBlocks(parsed.blocks);
            if (Array.isArray(parsed.sessions)) setSessions(parsed.sessions);
            if (Array.isArray(parsed.coachLogs)) setCoachLogs(parsed.coachLogs);
            if (Array.isArray(parsed.linkedStudents)) setLinkedStudents(parsed.linkedStudents);
            if (parsed.teacherStats !== undefined) setTeacherStats(parsed.teacherStats);
            if (Array.isArray(parsed.focusRooms)) setFocusRooms(parsed.focusRooms);
            if (Array.isArray(parsed.classGroups)) setClassGroups(parsed.classGroups);
            if (Array.isArray(parsed.pendingFocusApprovals)) {
              setPendingFocusApprovals(parsed.pendingFocusApprovals);
            }
            if (Array.isArray(parsed.approvalHistory)) {
              setApprovalHistory(parsed.approvalHistory);
            }
          }
        } catch {
          // geçersiz depolama verisi
        }
        return;
      }

      if (
        profile?.uid &&
        event.key === `${ACADEMIC_STORAGE_PREFIX}${profile.uid}` &&
        event.newValue
      ) {
        try {
          const parsed = JSON.parse(event.newValue) as Partial<AcademicToolkitState>;
          setAcademicState({
            trialExams: Array.isArray(parsed.trialExams) ? parsed.trialExams : [],
            mistakeCards: Array.isArray(parsed.mistakeCards) ? parsed.mistakeCards : [],
            curriculumStatus:
              parsed.curriculumStatus && typeof parsed.curriculumStatus === 'object'
                ? parsed.curriculumStatus
                : {},
            examEvents: Array.isArray(parsed.examEvents) ? parsed.examEvents : [],
            hedefNet: parsed.hedefNet !== undefined ? parsed.hedefNet : null,
          });
        } catch {
          // yoksay
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [authMode, enterDemoMode, profile?.uid]);

  // Supabase Auth dinleyicisi ve WebSocket gerçek zamanlı dinleyici
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const roleParam = params.get('role') as UserRole | null;
      const role: UserRole =
        roleParam === 'veli' || roleParam === 'ogretmen' ? roleParam : 'ogrenci';
      enterDemoMode(role);
      return;
    }

    const savedActive = readStoredDemoSession();
    if (savedActive) {
      enterDemoMode(savedActive.role || 'ogrenci', savedActive.sinifDuzeyi);
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      setSupabaseSession(null);
      setAuthMode((prev) => (prev === 'demo' ? 'demo' : 'unauthenticated'));
      return;
    }

    const client = supabase;
    let activeUidSynced: string | null = null;

    const handleSession = async (session: Session | null) => {
      if (!session) {
        activeUidSynced = null;
        setSupabaseSession(null);
        if (wsRef.current) {
          wsRef.current.close();
          wsRef.current = null;
        }
        setAuthMode((prev) => (prev === 'demo' ? 'demo' : 'unauthenticated'));
        return;
      }

      setSupabaseSession(session);
      if (activeUidSynced === session.user.id) {
        return;
      }
      activeUidSynced = session.user.id;

      setIsBusy(true);
      setErrorMessage(null);
      try {
        let accessToken = session.access_token;
        let reg: PendingRegistrationContext | null = pendingRegRef.current;
        pendingRegRef.current = null;

        if (!reg) {
          try {
            const rawStored = sessionStorage.getItem(PENDING_REG_STORAGE_KEY);
            if (rawStored) {
              reg = JSON.parse(rawStored) as PendingRegistrationContext;
              sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
            }
          } catch {
            // sessionStorage kullanılamıyorsa devam et
          }
        }

        const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
        if (!reg && (typeof meta.rol === 'string' || typeof meta.ad_soyad === 'string')) {
          reg = {
            rol:
              meta.rol === 'veli' || meta.rol === 'ogretmen' ? meta.rol : 'ogrenci',
            sinifDuzeyi: typeof meta.sinif_duzeyi === 'string' ? meta.sinif_duzeyi : undefined,
            adSoyad: typeof meta.ad_soyad === 'string' ? meta.ad_soyad : undefined,
            telefon: typeof meta.telefon === 'string' ? meta.telefon : undefined,
          };
        }

        const isFreshSignup = Boolean(reg);

        let res = await fetch('/api/me/sync', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(reg ?? {}),
        });

        if (res.status === 401) {
          const { data: refreshed } = await client.auth.refreshSession();
          if (refreshed.session?.access_token) {
            accessToken = refreshed.session.access_token;
            setSupabaseSession(refreshed.session);
            res = await fetch('/api/me/sync', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(reg ?? {}),
            });
          }
        }

        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401) {
            await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
          }
          throw new Error(data.error || 'Profil verileri yüklenemedi.');
        }

        const syncedProfile = data.profile as UserProfile;
        setProfile(syncedProfile);
        setBlocks(data.blocks ?? []);
        setSessions(data.sessions ?? []);
        setCoachLogs(data.coachLogs ?? []);
        setApiConnections(data.apiConnections ?? []);
        setHasLinkedParent(Boolean(data.hasLinkedParent));
        setPendingFocusApprovals(data.pendingFocusApprovals ?? []);
        setGuideMessages([]);
        setGoalContract(data.goalContract ?? null);

        if (syncedProfile.rol === 'ogrenci') {
          const storageKey = `${ACADEMIC_STORAGE_PREFIX}${syncedProfile.uid}`;
          const serverAcademic = data.academicState as AcademicToolkitState | null | undefined;
          let resolvedAcademic: AcademicToolkitState | null = null;
          if (
            serverAcademic &&
            (serverAcademic.trialExams.length > 0 ||
              serverAcademic.mistakeCards.length > 0 ||
              Object.keys(serverAcademic.curriculumStatus).length > 0 ||
              serverAcademic.examEvents.length > 0 ||
              serverAcademic.hedefNet != null)
          ) {
            resolvedAcademic = serverAcademic;
          } else {
            try {
              const rawLocal = window.localStorage.getItem(storageKey);
              if (rawLocal) {
                const parsed = JSON.parse(rawLocal) as Partial<AcademicToolkitState>;
                resolvedAcademic = {
                  trialExams: Array.isArray(parsed.trialExams) ? parsed.trialExams : [],
                  mistakeCards: Array.isArray(parsed.mistakeCards) ? parsed.mistakeCards : [],
                  curriculumStatus:
                    parsed.curriculumStatus && typeof parsed.curriculumStatus === 'object'
                      ? parsed.curriculumStatus
                      : {},
                  examEvents: Array.isArray(parsed.examEvents) ? parsed.examEvents : [],
                  hedefNet: parsed.hedefNet !== undefined ? parsed.hedefNet : null,
                };
              }
            } catch {
              // yoksay
            }
          }
          if (!resolvedAcademic) {
            resolvedAcademic = serverAcademic ?? EMPTY_ACADEMIC_STATE;
          }
          setAcademicState(resolvedAcademic);
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(resolvedAcademic));
          } catch {
            // yoksay
          }
        }

        if (isFreshSignup && syncedProfile.rol === 'ogrenci' && (data.apiConnections ?? []).length === 0) {
          setShowOnboardingWizard(true);
        }

        if (syncedProfile.rol === 'ogrenci') {
          const [linksRes, roomsRes, groupsRes] = await Promise.all([
            fetch('/api/student/parent-links', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/rooms', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/groups', { headers: { Authorization: `Bearer ${accessToken}` } }),
          ]);
          if (linksRes.ok) {
            const linksData = await linksRes.json();
            setParentInvite(linksData.activeInvite ?? null);
            setApprovedParents(linksData.approvedParents ?? []);
            setHasLinkedParent((linksData.approvedParents ?? []).length > 0);
          }
          if (roomsRes.ok) {
            const roomsData = await roomsRes.json();
            setFocusRooms(roomsData.rooms ?? []);
          }
          if (groupsRes.ok) {
            const groupsData = await groupsRes.json();
            setClassGroups(groupsData.groups ?? []);
          }
        } else if (syncedProfile.rol === 'veli') {
          const [studentsRes, approvalsRes] = await Promise.all([
            fetch('/api/parent/students', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/parent/focus-approvals', { headers: { Authorization: `Bearer ${accessToken}` } }),
          ]);
          if (studentsRes.ok) {
            const studentsData = await studentsRes.json();
            setLinkedStudents(studentsData.students ?? []);
          }
          if (approvalsRes.ok) {
            const approvalsData = await approvalsRes.json();
            setPendingFocusApprovals(approvalsData.requests ?? []);
            setApprovalHistory(approvalsData.history ?? []);
          }
        } else if (syncedProfile.rol === 'ogretmen') {
          const [statsRes, groupsRes] = await Promise.all([
            fetch('/api/teacher/pilot-stats', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/groups', { headers: { Authorization: `Bearer ${accessToken}` } }),
          ]);
          if (statsRes.ok) {
            const statsData = await statsRes.json();
            setTeacherStats(statsData.stats ?? null);
          }
          if (groupsRes.ok) {
            const groupsData = await groupsRes.json();
            setClassGroups(groupsData.groups ?? []);
          }
        }

        // WebSocket canlı bağlantısı (A3 veli onayı & D1 odak odaları)
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        if (wsRef.current) {
          wsRef.current.close();
        }
        const ws = new WebSocket(`${wsProto}//${window.location.host}/ws?token=${encodeURIComponent(accessToken)}`);
        wsRef.current = ws;

        ws.onmessage = async (event) => {
          try {
            const msg = JSON.parse(event.data) as { type: string; payload?: Record<string, unknown> };
            const { data: latestSessionData } = await client.auth.getSession();
            const latestToken = latestSessionData.session?.access_token ?? accessToken;

            if (msg.type === 'focus:approval-requested') {
              const r = await fetch('/api/parent/focus-approvals', {
                headers: { Authorization: `Bearer ${latestToken}` },
              });
              if (r.ok) {
                const d = await r.json();
                setPendingFocusApprovals(d.requests ?? []);
                setStatusNotice('Öğrenciden yeni odak oturumu kapatma onayı isteği geldi.');
              }
            } else if (msg.type === 'focus:approval-resolved') {
              const payload = msg.payload ?? {};
              const decision = payload.decision as string;
              setPendingFocusApprovals((prev) =>
                prev.filter((item) => item.istekId !== Number(payload.istekId))
              );
              if (decision === 'onaylandi') {
                if (payload.session) {
                  setSessions((prev) => [payload.session as FocusSession, ...prev]);
                }
                if (payload.block) {
                  const updatedBlk = payload.block as StudyBlock;
                  setBlocks((prev) =>
                    prev.map((b) => (b.blockId === updatedBlk.blockId ? updatedBlk : b))
                  );
                }
                setStatusNotice('Velin odak oturumunu bitirmeyi onayladı ve oturum kaydedildi.');
              } else {
                setStatusNotice(
                  'Velin henüz oturumu bitirmeyi onaylamadı; odak oturumuna devam edebilirsin.'
                );
              }
            } else if (msg.type === 'room:updated') {
              const r = await fetch('/api/rooms', {
                headers: { Authorization: `Bearer ${latestToken}` },
              });
              if (r.ok) {
                const d = await r.json();
                setFocusRooms(d.rooms ?? []);
              }
            } else if (msg.type === 'room:timer_updated') {
              const payload = msg.payload ?? {};
              const odaId = Number(payload.odaId);
              const timer = payload.timer as RoomTimerState | undefined;
              if (Number.isInteger(odaId) && timer) {
                setFocusRooms((prev) =>
                  prev.map((r) => (r.odaId === odaId ? { ...r, timer } : r))
                );
              }
            }
          } catch {
            // geçersiz ws mesajı
          }
        };

        setAuthMode('supabase');
      } catch (err) {
        activeUidSynced = null;
        setErrorMessage(
          err instanceof Error ? err.message : 'Veritabanı bağlantısı sırasında bir hata oluştu.'
        );
        setAuthMode('unauthenticated');
      } finally {
        setIsBusy(false);
      }
    };

    void client.auth.getSession().then(({ data }) => {
      void handleSession(data.session);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      void handleSession(session);
    });

    return () => {
      subscription.unsubscribe();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enterDemoMode]);

  const signInWithGoogle = useCallback(async (context?: PendingRegistrationContext) => {
    clearAllNotifications();
    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Supabase yapılandırması (VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY) henüz ortam değişkenlerine eklenmemiş.'
      );
      return;
    }
    setIsBusy(true);
    pendingRegRef.current = context ?? null;
    try {
      const settings = await fetchSupabaseAuthSettings();
      if (settings?.external?.google === false) {
        pendingRegRef.current = null;
        setErrorMessage(
          'Google ile Giriş henüz Supabase projenizde etkinleştirilmemiş. Supabase Paneli → Authentication → Providers → Google seçeneğini açıp Google Client ID/Secret ekleyin (şu an E-posta ve Şifre ile giriş/kayıt aktiftir).'
        );
        setIsBusy(false);
        return;
      }

      if (context) {
        try {
          sessionStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(context));
        } catch {
          // yoksay
        }
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err) {
      pendingRegRef.current = null;
      setErrorMessage(formatSupabaseAuthError(err, 'Google ile Giriş'));
      setIsBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      context?: PendingRegistrationContext
    ) => {
      clearAllNotifications();
      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail === 'test@test.com' && password === '123456') {
        enterDemoMode(context?.rol ?? 'ogrenci', context?.sinifDuzeyi);
        return;
      }
      if (!supabase || !isSupabaseConfigured) {
        setErrorMessage(
          'Supabase yapılandırması (VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY) henüz ortam değişkenlerine eklenmemiş.'
        );
        return;
      }
      setIsBusy(true);
      pendingRegRef.current = null;
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      } catch (err) {
        setErrorMessage(formatSupabaseAuthError(err, 'E-posta/Şifre ile Giriş'));
        setIsBusy(false);
      }
    },
    [clearAllNotifications, enterDemoMode, setErrorMessage]
  );

  const signUpWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      adSoyad: string;
      rol: UserRole;
      sinifDuzeyi?: string;
      telefon?: string;
      kvkkAccepted?: boolean;
    }) => {
      clearAllNotifications();
      if (!params.kvkkAccepted) {
        setErrorMessage('Kayıt için KVKK Aydınlatma Metni ve açık rıza onayını işaretlemelisiniz.');
        return;
      }
      if (!supabase || !isSupabaseConfigured) {
        setErrorMessage(
          'Supabase yapılandırması (VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY) henüz ortam değişkenlerine eklenmemiş.'
        );
        return;
      }
      setIsBusy(true);
      const regCtx: PendingRegistrationContext = {
        rol: params.rol,
        sinifDuzeyi: params.sinifDuzeyi,
        adSoyad: params.adSoyad,
        telefon: params.telefon,
      };
      pendingRegRef.current = regCtx;
      const kvkkAcceptedAt = new Date().toISOString();
      try {
        const { data, error } = await supabase.auth.signUp({
          email: params.email.trim(),
          password: params.password,
          options: {
            data: {
              full_name: params.adSoyad.trim(),
              ad_soyad: params.adSoyad.trim(),
              rol: params.rol,
              sinif_duzeyi: params.sinifDuzeyi,
              telefon: params.telefon,
              kvkk_accepted: true,
              kvkk_accepted_at: kvkkAcceptedAt,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setStatusNotice(
            'Kayıt oluşturuldu. E-posta doğrulama açıksa gelen kutunuzdaki onay bağlantısına tıklayın.'
          );
          setIsBusy(false);
        }
      } catch (err) {
        pendingRegRef.current = null;
        setErrorMessage(formatSupabaseAuthError(err, 'E-posta/Şifre ile Kayıt'));
        setIsBusy(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    setErrorMessage(null);
    setStatusNotice(null);
    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage(
        'Supabase yapılandırması (VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY) henüz ortam değişkenlerine eklenmemiş.'
      );
      return false;
    }
    setIsBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw error;
      setStatusNotice(
        'Şifre sıfırlama bağlantısı e-posta adresine gönderildi. Gelen kutunu kontrol edebilirsin.'
      );
      return true;
    } catch (err) {
      setErrorMessage(formatSupabaseAuthError(err, 'Şifre Sıfırlama'));
      return false;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    clearAllNotifications();
    setShowOnboardingWizard(false);
    clearStoredDemoSession();
    try {
      window.sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
    } catch {
      // depolama kapalıysa yoksay
    }
    if (authMode === 'supabase' && supabase) {
      await supabase.auth.signOut();
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setProfile(null);
    setBlocks([]);
    setSessions([]);
    setCoachLogs([]);
    setApiConnections([]);
    setDemoRawApiKey(null);
    setParentInvite(null);
    setApprovedParents([]);
    setHasLinkedParent(false);
    setLinkedStudents([]);
    setTeacherStats(null);
    setGuideMessages([]);
    setPendingFocusApprovals([]);
    setApprovalHistory([]);
    setFocusRooms([]);
    setClassGroups([]);
    setGoalContract(null);
    setAuthMode('unauthenticated');
  }, [authMode, clearAllNotifications]);

  const resetDemoData = useCallback(() => {
    const role = profile?.rol ?? 'ogrenci';
    const fresh = createInitialDemoSnapshot(role);
    setProfile({
      ...fresh.profile,
      kvkkOnayTarihi: new Date().toISOString(),
    });
    setBlocks(fresh.blocks);
    setSessions(fresh.sessions);
    setCoachLogs(fresh.coachLogs);
    setLinkedStudents(fresh.linkedStudents);
    setTeacherStats(fresh.teacherStats);
    setPendingFocusApprovals(fresh.pendingFocusApprovals);
    setApprovalHistory(fresh.approvalHistory);
    setFocusRooms(fresh.focusRooms);
    setClassGroups(fresh.classGroups);
    setAcademicState(fresh.academicState);
    setParentInvite(fresh.parentInvite);
    setApprovedParents(fresh.approvedParents);
    setHasLinkedParent(fresh.hasLinkedParent);
    setGoalContract(fresh.goalContract);
    setGuideMessages(fresh.guideMessages);
    clearDemoParentInvites();
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
      window.localStorage.removeItem('timecoach_wellness_today_v1');
      window.sessionStorage.removeItem('timecoach_wellness_dismissed_today');
      if (fresh.profile.uid && fresh.profile.rol === 'ogrenci') {
        window.localStorage.setItem(
          `${ACADEMIC_STORAGE_PREFIX}${fresh.profile.uid}`,
          JSON.stringify(fresh.academicState)
        );
      }
    } catch {
      // yoksay
    }
    setErrorMessage(null);
    setStatusNotice('Tüm demo verileri başlangıç durumuna sıfırlandı.');
  }, [profile?.rol, setErrorMessage, setStatusNotice]);

  const exportMyData = useCallback(async () => {
    if (!profile) return;
    setErrorMessage(null);
    try {
      let jsonText = '';
      if (authMode === 'supabase') {
        const data = await authFetch('/api/me/export', { method: 'GET' });
        jsonText = JSON.stringify(data, null, 2);
      } else {
        const payload = buildKvkkExportPayload({
          profile,
          blocks,
          sessions,
          coachLogs,
          apiConnections,
          approvedParents,
        });
        jsonText = JSON.stringify(payload, null, 2);
      }

      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `timecoach-kvkk-verilerim-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatusNotice('KVKK Madde 11 kapsamındaki kişisel verilerin JSON dosyası olarak indirildi.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Kişisel veriler dışa aktarılamadı.'
      );
    }
  }, [
    apiConnections,
    approvedParents,
    authFetch,
    authMode,
    blocks,
    coachLogs,
    profile,
    sessions,
    setErrorMessage,
    setStatusNotice,
  ]);

  const deleteMyAccount = useCallback(async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      if (authMode === 'supabase') {
        await authFetch('/api/me', { method: 'DELETE' });
        if (supabase) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        }
      }
      clearStoredDemoSession();
      try {
        window.localStorage.removeItem(DEMO_STORAGE_KEY);
        if (profile?.uid) {
          window.localStorage.removeItem(`${ACADEMIC_STORAGE_PREFIX}${profile.uid}`);
        }
        window.sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
      } catch {
        // depolama kapalıysa yoksay
      }
      setAcademicState(EMPTY_ACADEMIC_STATE);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      clearAllNotifications();
      setShowOnboardingWizard(false);
      setProfile(null);
      setBlocks([]);
      setSessions([]);
      setCoachLogs([]);
      setApiConnections([]);
      setDemoRawApiKey(null);
      setLinkedStudents([]);
      setTeacherStats(null);
      setGuideMessages([]);
      setPendingFocusApprovals([]);
      setApprovalHistory([]);
      setFocusRooms([]);
      setClassGroups([]);
      setGoalContract(null);
      setAuthMode('unauthenticated');
      setStatusNotice(
        authMode === 'supabase'
          ? 'Hesabın ve ilişkili tüm verilerin kalıcı olarak silindi.'
          : 'Demo oturumu ve yerel verilerin tamamen temizlendi.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Hesap ve veriler silinirken hata oluştu.'
      );
    } finally {
      setIsBusy(false);
    }
  }, [authFetch, authMode, clearAllNotifications, setErrorMessage, setStatusNotice]);

  const analysis: WeeklyAnalysis = useMemo(
    () => analyzeLast7Days(blocks, sessions),
    [blocks, sessions]
  );

  const activeAiConnection = useMemo(
    () => apiConnections.find((c) => c.aktifMi) ?? null,
    [apiConnections]
  );

  // Demo modunda sunucuda GEMINI_API_KEY hazırsa Gemini 4 Hydrogen varsayılan olarak bağlanır
  useEffect(() => {
    if (
      authMode === 'demo' &&
      serverGeminiConfigured &&
      !autoSeededServerGemini &&
      apiConnections.length === 0
    ) {
      setAutoSeededServerGemini(true);
      setApiConnections([
        {
          baglantiId: 1,
          saglayici: 'gemini',
          seciliModel: AI_PROVIDER_CATALOG.gemini.defaultModel,
          maskeliAnahtar: 'Sunucu Anahtarı',
          useServerKey: true,
          aktifMi: true,
        },
      ]);
    }
  }, [apiConnections.length, authMode, autoSeededServerGemini, serverGeminiConfigured]);

  const saveProfileInfo = useCallback(
    async (updates: {
      adSoyad: string;
      sinifDuzeyi: string;
      hedefSinav: string;
      gunlukHedefDk: number;
      oturumSuresiDk: number;
      molaSuresiDk: number;
    }) => {
      setErrorMessage(null);
      setIsBusy(true);
      try {
        if (authMode === 'supabase') {
          await authFetch('/api/me', {
            method: 'PUT',
            body: JSON.stringify(updates),
          });
        }
        setProfile((prev) => {
          const next = prev ? { ...prev, ...updates } : prev;
          if (authMode === 'demo' && next) {
            writeStoredDemoSession({
              authMode: 'demo',
              role: next.rol,
              sinifDuzeyi: next.sinifDuzeyi,
            });
          }
          return next;
        });
        setStatusNotice('Profil bilgileri ve günlük çalışma hedeflerin kaydedildi.');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Profil bilgileri kaydedilemedi.');
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [authFetch, authMode]
  );

  const saveProfileAndGeneratePlan = useCallback(
    async (updates: {
      adSoyad: string;
      sinifDuzeyi: string;
      hedefSinav: string;
      gunlukHedefDk: number;
      oturumSuresiDk: number;
      molaSuresiDk: number;
      haftalikMusaitlik: WeeklyAvailability;
      smartBalance?: boolean;
    }) => {
      setErrorMessage(null);
      setIsBusy(true);
      try {
        const smartBalance = updates.smartBalance === true;
        if (authMode === 'supabase') {
          await authFetch('/api/me', {
            method: 'PUT',
            body: JSON.stringify({
              adSoyad: updates.adSoyad,
              sinifDuzeyi: updates.sinifDuzeyi,
              hedefSinav: updates.hedefSinav,
              gunlukHedefDk: updates.gunlukHedefDk,
              oturumSuresiDk: updates.oturumSuresiDk,
              molaSuresiDk: updates.molaSuresiDk,
              haftalikMusaitlik: updates.haftalikMusaitlik,
            }),
          });
          const generated = await authFetch('/api/planner/generate', {
            method: 'POST',
            body: JSON.stringify({
              gunlukHedefDk: updates.gunlukHedefDk,
              oturumSuresiDk: updates.oturumSuresiDk,
              molaSuresiDk: updates.molaSuresiDk,
              haftalikMusaitlik: updates.haftalikMusaitlik,
              smartBalance,
            }),
          });
          setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
          setBlocks(generated.blocks ?? []);
          setStatusNotice(
            smartBalance
              ? `Akıllı dengeleme ile ${generated.generatedCount} çalışma bloğu oluşturuldu.`
              : `Yerel kural motoru ${generated.generatedCount} çalışma bloğu oluşturdu.`
          );
          return;
        }

        const smartBoost = smartBalance
          ? buildSmartBoostFromAcademicState(academicState)
          : undefined;
        const drafts = generateWeeklySchedule({
          availability: updates.haftalikMusaitlik,
          gunlukHedefDk: updates.gunlukHedefDk,
          oturumSuresiDk: updates.oturumSuresiDk,
          molaSuresiDk: updates.molaSuresiDk,
          includePastDays: false,
          smartBoost,
        });
        const baseId = Date.now();
        const preserved = blocks.filter(
          (b) => !(b.durum === 'bekliyor' && b.kaynak === 'kural_motoru')
        );
        const newBlocks: StudyBlock[] = drafts.map((d, idx) => ({
          blockId: baseId + idx,
          userId: profile?.id ?? 1,
          ...d,
        }));
        const mergedBlocks = [...preserved, ...newBlocks];

        setProfile((prev) => {
          const next = prev ? { ...prev, ...updates } : prev;
          if (next) {
            writeStoredDemoSession({
              authMode: 'demo',
              role: next.rol,
              sinifDuzeyi: next.sinifDuzeyi,
            });
          }
          return next;
        });
        setBlocks(mergedBlocks);
        setStatusNotice(
          smartBalance
            ? `Akıllı dengeleme ile ${newBlocks.length} yeni çalışma bloğu oluşturuldu.`
            : `Yerel kural motoru ${newBlocks.length} yeni çalışma bloğu oluşturdu.`
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Program oluşturulamadı.');
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [academicState, authFetch, authMode, blocks, profile?.id]
  );

  // D3: Odak ses tercihini güncelle
  const updateFocusSound = useCallback(
    async (sound: FocusSoundType) => {
      setProfile((prev) => (prev ? { ...prev, odakSesiTercihi: sound } : prev));
      if (authMode === 'supabase') {
        try {
          await authFetch('/api/me', {
            method: 'PUT',
            body: JSON.stringify({ odakSesiTercihi: sound }),
          });
        } catch {
          // arka plan tercihi hatasını sessiz tut
        }
      }
    },
    [authFetch, authMode]
  );

  const addStudyBlock = useCallback(
    async (draft: {
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/blocks', {
          method: 'POST',
          body: JSON.stringify({ ...draft, kaynak: 'manuel' }),
        });
        setBlocks((prev) => [...prev, res.block]);
        setStatusNotice(`${draft.dersAdi} bloğu programa eklendi.`);
        return res.block as StudyBlock;
      }
      const newBlock: StudyBlock = {
        blockId: Date.now(),
        userId: profile?.id ?? 1,
        dersAdi: draft.dersAdi,
        konuNotu: draft.konuNotu,
        baslangicZamani: draft.baslangicZamani,
        sureDk: draft.sureDk,
        molaDk: draft.molaDk,
        durum: 'bekliyor',
        kaynak: 'manuel',
      };
      setBlocks((prev) => [...prev, newBlock]);
      setStatusNotice(`${draft.dersAdi} bloğu programa eklendi.`);
      return newBlock;
    },
    [authFetch, authMode, profile?.id]
  );

  const updateStudyBlock = useCallback(
    async (
      blockId: number,
      updates: {
        dersAdi?: string;
        konuNotu?: string;
        baslangicZamani?: string;
        sureDk?: number;
      }
    ) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/blocks/${blockId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates),
        });
        setBlocks((prev) =>
          prev.map((b) => (b.blockId === blockId ? (res.block as StudyBlock) : b))
        );
        setStatusNotice('Çalışma bloğu güncellendi.');
        return res.block as StudyBlock;
      }
      let updatedBlock: StudyBlock | null = null;
      setBlocks((prev) =>
        prev.map((b) => {
          if (b.blockId !== blockId) return b;
          updatedBlock = {
            ...b,
            ...(updates.dersAdi !== undefined ? { dersAdi: updates.dersAdi.trim() } : {}),
            ...(updates.konuNotu !== undefined ? { konuNotu: updates.konuNotu.trim() } : {}),
            ...(updates.baslangicZamani !== undefined
              ? { baslangicZamani: updates.baslangicZamani }
              : {}),
            ...(updates.sureDk !== undefined ? { sureDk: updates.sureDk } : {}),
          };
          return updatedBlock;
        })
      );
      setStatusNotice('Çalışma bloğu güncellendi.');
      return updatedBlock;
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const removeStudyBlock = useCallback(
    async (blockId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        await authFetch(`/api/blocks/${blockId}`, { method: 'DELETE' });
      }
      setBlocks((prev) => prev.filter((b) => b.blockId !== blockId));
    },
    [authFetch, authMode, setErrorMessage]
  );

  // A3: Oturum kaydetme (Veli bağlıyken kapatma talebi veli onayına gönderilir)
  const completeFocusSession = useCallback(
    async (payload: {
      blockId: number;
      hedefSureDk: number;
      gerceklesenSure: number;
      gerceklesenSaniye: number;
      engellenenUygulamaSayisi: number;
      kesintiNedeni: string | null;
      completed: boolean;
      requireParentApproval?: boolean;
    }): Promise<{ status: 'saved' | 'awaiting_parent'; approvalRequest?: FocusApprovalRequest }> => {
      setErrorMessage(null);
      const shouldAskParent =
        payload.requireParentApproval ?? (hasLinkedParent && !payload.completed);

      if (authMode === 'supabase') {
        if (shouldAskParent) {
          const res = await authFetch('/api/focus/approval-request', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setPendingFocusApprovals((prev) => [res.approvalRequest, ...prev]);
          setStatusNotice(
            'Veli onayı istendi. Velin onaylayana kadar oturumun açık tutulacak.'
          );
          return { status: 'awaiting_parent', approvalRequest: res.approvalRequest };
        }

        const res = await authFetch('/api/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.requiresParentApproval) {
          setPendingFocusApprovals((prev) => [res.approvalRequest, ...prev]);
          setStatusNotice(
            'Veli onayı istendi. Velin onaylayana kadar oturumun açık tutulacak.'
          );
          return { status: 'awaiting_parent', approvalRequest: res.approvalRequest };
        }
        setSessions((prev) => [res.session, ...prev]);
        setBlocks((prev) =>
          prev.map((b) => (b.blockId === payload.blockId ? res.block : b))
        );
        setStatusNotice('Odak oturumu veritabanına kaydedildi.');
        return { status: 'saved' };
      }

      if (shouldAskParent) {
        const req: FocusApprovalRequest = {
          istekId: Date.now(),
          ogrenciUserId: profile?.id ?? 1,
          ogrenciAdSoyad: profile?.adSoyad ?? 'Öğrenci',
          blockId: payload.blockId,
          hedefSureDk: payload.hedefSureDk,
          gerceklesenSure: payload.gerceklesenSure,
          gerceklesenSaniye: payload.gerceklesenSaniye,
          engellenenUygulamaSayisi: payload.engellenenUygulamaSayisi,
          kesintiNedeni: payload.kesintiNedeni,
          markCompleted: payload.completed,
          durum: 'bekliyor',
          veliNotu: null,
          createdAt: new Date().toISOString(),
        };
        setPendingFocusApprovals((prev) => [req, ...prev]);
        setStatusNotice(
          'Demo modunda veli onay isteği oluşturuldu; onay gelene kadar oturum kapanmaz.'
        );
        return { status: 'awaiting_parent', approvalRequest: req };
      }

      const now = new Date();
      const startedAt = new Date(now.getTime() - payload.gerceklesenSaniye * 1000);
      const newSession: FocusSession = {
        sessionId: Date.now(),
        blockId: payload.blockId,
        userId: profile?.id ?? 1,
        hedefSureDk: payload.hedefSureDk,
        gerceklesenSure: payload.gerceklesenSure,
        gerceklesenSaniye: payload.gerceklesenSaniye,
        engellenenUygulamaSayisi: payload.engellenenUygulamaSayisi,
        kesintiNedeni: payload.kesintiNedeni,
        veliOnayDurumu: 'onay_gerekmiyor',
        baslangicZamani: startedAt.toISOString(),
        bitisZamani: now.toISOString(),
      };
      setSessions((prev) => [newSession, ...prev]);
      if (payload.completed) {
        setBlocks((prev) =>
          prev.map((b) =>
            b.blockId === payload.blockId ? { ...b, durum: 'tamamlandi' } : b
          )
        );
      }
      setStatusNotice('Odak oturumu istatistiklere kaydedildi.');
      return { status: 'saved' };
    },
    [authFetch, authMode, hasLinkedParent, profile?.adSoyad, profile?.id]
  );

  // A3: Demo veya canlı ortamda veli onayını atomik olarak yanıtla
  const resolveParentFocusApproval = useCallback(
    async (istekId: number, decision: 'onaylandi' | 'reddedildi', veliNotu?: string) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/parent/focus-approvals/${istekId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ decision, veliNotu }),
        });
        setPendingFocusApprovals(res.requests ?? []);
        if (Array.isArray(res.history)) setApprovalHistory(res.history);
        if (res.students) setLinkedStudents(res.students);
        setStatusNotice(
          decision === 'onaylandi'
            ? 'Oturum kapatma isteği onaylandı, blok tamamlandı ve odak süresi istatistiklere işlendi.'
            : 'İstek reddedildi; öğrenci çalışmaya devam edebilir.'
        );
        return;
      }

      const atomic = applyFocusApprovalAtomic({
        pendingApprovals: pendingFocusApprovals,
        blocks,
        sessions,
        linkedStudents,
        istekId,
        decision,
        veliNotu,
      });

      if (!atomic.found) return;

      setPendingFocusApprovals(atomic.nextPendingApprovals);
      if (atomic.resolvedRequest) {
        const resolvedItem = atomic.resolvedRequest;
        setApprovalHistory((prev) => [
          resolvedItem,
          ...prev.filter((r) => r.istekId !== istekId),
        ]);
      }
      setBlocks(atomic.nextBlocks);
      setSessions(atomic.nextSessions);
      setLinkedStudents(atomic.nextLinkedStudents);

      if (decision === 'onaylandi') {
        setStatusNotice(
          'Veli onayı verildi: blok tamamlandı olarak işaretlendi ve odak süresi istatistiklere eklendi.'
        );
      } else {
        setStatusNotice('Veli onayı reddedildi; öğrenci oturuma devam ediyor.');
      }
    },
    [authFetch, authMode, blocks, linkedStudents, pendingFocusApprovals, sessions, setErrorMessage, setStatusNotice]
  );

  // B1: Minimum token bağlantı testi
  const testAiConnection = useCallback(
    async (
      saglayici: AiProviderName,
      rawApiKey: string,
      model?: string | null,
      useServerKey?: boolean
    ): Promise<{ ok: boolean; message: string; detail?: string }> => {
      const res = await fetch('/api/ai-connections/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          saglayici,
          apiKey: rawApiKey,
          model,
          useServerKey: Boolean(useServerKey),
        }),
      });
      const data = await res.json().catch(() => ({}));
      return {
        ok: Boolean(data.ok),
        message: data.message || 'Bağlantı başarısız, anahtarı kontrol edin ❌',
        detail: data.detail,
      };
    },
    []
  );

  // B3: NVIDIA dinamik model listesi yükleme
  const loadNvidiaModels = useCallback(async (rawApiKey?: string | null) => {
    try {
      const res = await fetch('/api/ai-providers/nvidia/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: rawApiKey ?? null }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.models) && data.models.length > 0) {
        setNvidiaModels(data.models);
        return data.models as AiModelOption[];
      }
    } catch {
      // katalog yedeği
    }
    return AI_PROVIDER_CATALOG.nvidia.models;
  }, []);

  // Çoklu AI Sağlayıcı kaydet/model güncelle/aktifleştir/sil
  const saveAiConnection = useCallback(
    async (saglayici: AiProviderName, rawApiKey: string, seciliModel?: string | null) => {
      setErrorMessage(null);
      setIsBusy(true);
      const chosenModel = seciliModel || AI_PROVIDER_CATALOG[saglayici].defaultModel;
      setLastModelUsed(null);
      try {
        if (authMode === 'supabase') {
          const res = await authFetch('/api/ai-connections', {
            method: 'POST',
            body: JSON.stringify({ saglayici, apiKey: rawApiKey, seciliModel: chosenModel }),
          });
          setApiConnections(res.connections ?? []);
          setStatusNotice('AI sağlayıcı ve seçili model şifrelenerek kaydedildi.');
          return;
        }

        const clean = rawApiKey.trim();
        const masked = clean.length <= 4 ? '••••' : `••••${clean.slice(-4)}`;
        setDemoRawApiKey(clean);
        setApiConnections((prev) => {
          const inactivePrev = prev.map((c) => ({ ...c, aktifMi: false }));
          const existingIdx = inactivePrev.findIndex((c) => c.saglayici === saglayici);
          const entry: ApiConnectionInfo = {
            baglantiId: existingIdx >= 0 ? inactivePrev[existingIdx].baglantiId : Date.now(),
            saglayici,
            seciliModel: chosenModel,
            maskeliAnahtar: masked,
            useServerKey: false,
            aktifMi: true,
          };
          if (existingIdx >= 0) {
            inactivePrev[existingIdx] = entry;
            return inactivePrev;
          }
          return [entry, ...inactivePrev];
        });
        setStatusNotice('AI sağlayıcı bağlantısı ve model seçimi etkinleştirildi.');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'API anahtarı kaydedilemedi.');
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [authFetch, authMode]
  );

  const connectServerGemini = useCallback(
    async (seciliModel?: string | null) => {
      if (!serverGeminiConfigured) return;
      setErrorMessage(null);
      setIsBusy(true);
      const chosenModel = seciliModel || AI_PROVIDER_CATALOG.gemini.defaultModel;
      setLastModelUsed(null);
      try {
        if (authMode === 'supabase') {
          const res = await authFetch('/api/ai-connections', {
            method: 'POST',
            body: JSON.stringify({
              saglayici: 'gemini',
              useServerKey: true,
              seciliModel: chosenModel,
            }),
          });
          setApiConnections(res.connections ?? []);
          setStatusNotice(`Sistem Gemini bağlantısı (${chosenModel}) etkinleştirildi.`);
          return;
        }

        setDemoRawApiKey(null);
        setApiConnections((prev) => {
          const inactivePrev = prev.map((c) => ({ ...c, aktifMi: false }));
          const existingIdx = inactivePrev.findIndex((c) => c.saglayici === 'gemini');
          const entry: ApiConnectionInfo = {
            baglantiId: existingIdx >= 0 ? inactivePrev[existingIdx].baglantiId : Date.now(),
            saglayici: 'gemini',
            seciliModel: chosenModel,
            maskeliAnahtar: 'Sunucu Anahtarı',
            useServerKey: true,
            aktifMi: true,
          };
          if (existingIdx >= 0) {
            inactivePrev[existingIdx] = entry;
            return inactivePrev;
          }
          return [entry, ...inactivePrev];
        });
        setStatusNotice(`Sistem Gemini bağlantısı (${chosenModel}) etkinleştirildi.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Sistem Gemini bağlantısı kurulamadı.');
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [authFetch, authMode, serverGeminiConfigured]
  );

  const updateAiConnectionModel = useCallback(
    async (baglantiId: number, seciliModel: string) => {
      setErrorMessage(null);
      setLastModelUsed(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/ai-connections/${baglantiId}/model`, {
          method: 'PATCH',
          body: JSON.stringify({ seciliModel }),
        });
        setApiConnections(res.connections ?? []);
        setStatusNotice(`Model "${seciliModel}" olarak güncellendi.`);
        return;
      }
      setApiConnections((prev) =>
        prev.map((c) => (c.baglantiId === baglantiId ? { ...c, seciliModel } : c))
      );
      setStatusNotice(`Model "${seciliModel}" olarak güncellendi.`);
    },
    [authFetch, authMode]
  );

  const activateAiConnection = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      setLastModelUsed(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/ai-connections/${baglantiId}/activate`, {
          method: 'PATCH',
        });
        setApiConnections(res.connections ?? []);
        return;
      }
      setApiConnections((prev) =>
        prev.map((c) => ({ ...c, aktifMi: c.baglantiId === baglantiId }))
      );
    },
    [authFetch, authMode]
  );

  const removeAiConnection = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      setLastModelUsed(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/ai-connections/${baglantiId}`, {
          method: 'DELETE',
        });
        setApiConnections(res.connections ?? []);
        return;
      }
      setApiConnections((prev) => prev.filter((c) => c.baglantiId !== baglantiId));
      setDemoRawApiKey(null);
    },
    [authFetch, authMode]
  );

  const requestAiCoachMessage = useCallback(
    async (mode: 'coaching' | 'optimize' = 'coaching') => {
      setErrorMessage(null);
      if (!activeAiConnection) {
        setErrorMessage('AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.');
        return null;
      }

      setIsBusy(true);
      try {
        if (authMode === 'supabase') {
          const res = await authFetch('/api/coach/generate', {
            method: 'POST',
            body: JSON.stringify({
              mode,
              model: activeAiConnection.seciliModel,
              useServerKey: Boolean(activeAiConnection.useServerKey),
            }),
          });
          setLastModelUsed(res.modelUsed ?? activeAiConnection.seciliModel ?? null);
          setCoachLogs((prev) => [res.log, ...prev]);
          setStatusNotice('AI Koç önerisi oluşturuldu.');
          return res.log as CoachLog;
        }

        const res = await fetch('/api/coach/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: activeAiConnection.saglayici,
            model: activeAiConnection.seciliModel,
            apiKey: activeAiConnection.useServerKey ? undefined : demoRawApiKey,
            useServerKey: Boolean(activeAiConnection.useServerKey),
            analysis,
            user: profile ?? {
              adSoyad: 'Deniz Yılmaz',
              sinifDuzeyi: '11. Sınıf',
              hedefSinav: 'YKS',
              oturumSuresiDk: 50,
            },
            mode,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'AI Koç yanıt üretemedi.');
        }

        setLastModelUsed(data.modelUsed ?? activeAiConnection.seciliModel ?? null);
        const newLog: CoachLog = {
          logId: Date.now(),
          userId: profile?.id ?? 1,
          tetikleyiciDurum: mode === 'optimize' ? 'program_optimizasyon' : analysis.trigger,
          uretilenMesaj: data.message,
          onerilenSureDk: analysis.recommendedDurationDk,
          onerilenDers: analysis.recommendedSubject,
          kullaniciTepkisi: null,
          olusturulmaZamani: new Date().toISOString(),
        };
        setCoachLogs((prev) => [newLog, ...prev]);
        setStatusNotice('AI Koç mesajı bağlı sağlayıcıyla üretildi.');
        return newLog;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'AI Koç servisine ulaşılamadı.'
        );
        return null;
      } finally {
        setIsBusy(false);
      }
    },
    [activeAiConnection, analysis, authFetch, authMode, demoRawApiKey, profile]
  );

  const respondToCoachLog = useCallback(
    async (logId: number, feedback: CoachFeedback): Promise<StudyBlock | null> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/coach/logs/${logId}/feedback`, {
          method: 'POST',
          body: JSON.stringify({ feedback }),
        });
        setCoachLogs((prev) =>
          prev.map((l) => (l.logId === logId ? res.log : l))
        );
        if (res.createdBlock) {
          setBlocks((prev) => [res.createdBlock, ...prev]);
          setStatusNotice('Hafif telafi bloğu bugünkü programına eklendi.');
          return res.createdBlock as StudyBlock;
        }
        return null;
      }

      const target = coachLogs.find((l) => l.logId === logId);
      setCoachLogs((prev) =>
        prev.map((l) => (l.logId === logId ? { ...l, kullaniciTepkisi: feedback } : l))
      );

      if (feedback === 'kabul_etti') {
        const draft = buildCoachRecoveryBlock({
          dersAdi: target?.onerilenDers ?? analysis.recommendedSubject,
          sureDk: target?.onerilenSureDk ?? analysis.recommendedDurationDk,
        });
        const createdBlock: StudyBlock = {
          blockId: Date.now(),
          userId: profile?.id ?? 1,
          ...draft,
        };
        setBlocks((prev) => [createdBlock, ...prev]);
        setStatusNotice(`${createdBlock.sureDk} dk ${createdBlock.dersAdi} telafi bloğu bugüne eklendi.`);
        return createdBlock;
      }
      return null;
    },
    [analysis.recommendedDurationDk, analysis.recommendedSubject, authFetch, authMode, coachLogs, profile?.id]
  );

  // C3: Birleşik AI Koç & AI Rehber sohbet motoru
  const sendGuideCommand = useCallback(
    async (text: string) => {
      setErrorMessage(null);
      if (!activeAiConnection) {
        setErrorMessage('AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.');
        return;
      }

      const userMsg: GuideMessage = {
        id: Date.now(),
        role: 'user',
        text: text.trim(),
        timestamp: new Date().toISOString(),
      };
      setGuideMessages((prev) => [...prev, userMsg]);
      setIsBusy(true);

      try {
        if (authMode === 'supabase') {
          const res = await authFetch('/api/coach/chat', {
            method: 'POST',
            body: JSON.stringify({
              message: text,
              model: activeAiConnection.seciliModel,
              useServerKey: Boolean(activeAiConnection.useServerKey),
            }),
          });
          setLastModelUsed(res.modelUsed ?? activeAiConnection.seciliModel ?? null);
          setBlocks(res.blocks ?? []);
          setGuideMessages((prev) => [
            ...prev,
            {
              id: Date.now() + 1,
              role: 'assistant',
              text: res.reply,
              appliedSummary: res.summary ?? undefined,
              timestamp: new Date().toISOString(),
            },
          ]);
          if (res.summary) {
            setStatusNotice('AI Koç takvimini güncelledi.');
          }
          return;
        }

        const res = await fetch('/api/guide/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: activeAiConnection.saglayici,
            model: activeAiConnection.seciliModel,
            apiKey: activeAiConnection.useServerKey ? undefined : demoRawApiKey,
            useServerKey: Boolean(activeAiConnection.useServerKey),
            message: text,
            blocks,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'AI yanıtı üretilemedi.');
        }

        setLastModelUsed(data.modelUsed ?? activeAiConnection.seciliModel ?? null);
        const operations = (data.operations ?? []) as ScheduleOperation[];
        const mutation = applyScheduleOperations(blocks, operations);
        const hasChanges =
          mutation.modifiedBlockIds.length > 0 ||
          mutation.deletedBlockIds.length > 0 ||
          mutation.createdDrafts.length > 0;

        if (hasChanges) {
          const createdBlocks: StudyBlock[] = mutation.createdDrafts.map((d, idx) => ({
            blockId: Date.now() + idx + 10,
            userId: profile?.id ?? 1,
            ...d,
          }));
          setBlocks([...mutation.updatedBlocks, ...createdBlocks]);
          setStatusNotice('AI Koç takvimini güncelledi.');
        }

        setGuideMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            text: data.reply,
            appliedSummary: hasChanges ? mutation.summary : undefined,
            timestamp: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI yanıt üretemedi.';
        setErrorMessage(msg);
        setGuideMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            text: `İşlem tamamlanamadı: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsBusy(false);
      }
    },
    [activeAiConnection, authFetch, authMode, blocks, demoRawApiKey, profile?.id]
  );

  // C1: Odak Modu içinde canlı soru sorma (Metin / Kamera Fotoğrafı / PDF)
  const askFocusCoachQuestion = useCallback(
    async (params: {
      question: string;
      subject: string;
      mediaMimeType?: string;
      mediaBase64?: string;
    }): Promise<string> => {
      if (!activeAiConnection) {
        throw new Error('AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.');
      }

      if (authMode === 'supabase') {
        const res = await authFetch('/api/coach/ask', {
          method: 'POST',
          body: JSON.stringify({
            ...params,
            model: activeAiConnection.seciliModel,
            useServerKey: Boolean(activeAiConnection.useServerKey),
          }),
        });
        setLastModelUsed(res.modelUsed ?? activeAiConnection.seciliModel ?? null);
        return res.answer as string;
      }

      const res = await fetch('/api/coach/ask-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activeAiConnection.saglayici,
          model: activeAiConnection.seciliModel,
          apiKey: activeAiConnection.useServerKey ? undefined : demoRawApiKey,
          useServerKey: Boolean(activeAiConnection.useServerKey),
          ...params,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Soru yanıtlanamadı.');
      }
      setLastModelUsed(data.modelUsed ?? activeAiConnection.seciliModel ?? null);
      return data.answer as string;
    },
    [activeAiConnection, authFetch, authMode, demoRawApiKey]
  );

  // Madde 5: Aktif Geri Çağırma & Konu Pekiştirme Mini Quizi
  const generateMiniQuiz = useCallback(
    async (params: {
      dersAdi: string;
      konu: string;
      notMetni?: string;
      hataNedeni?: MistakeReason;
      useAi?: boolean;
    }): Promise<MiniQuizResult> => {
      if (authMode === 'supabase') {
        const res = await authFetch('/api/coach/mini-quiz', {
          method: 'POST',
          body: JSON.stringify({
            ...params,
            useAi: Boolean(params.useAi && activeAiConnection),
            model: activeAiConnection?.seciliModel,
            useServerKey: Boolean(activeAiConnection?.useServerKey),
          }),
        });
        if (res.modelUsed) {
          setLastModelUsed(res.modelUsed);
        }
        return res as MiniQuizResult;
      }

      const res = await fetch('/api/coach/mini-quiz-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          useAi: Boolean(params.useAi && activeAiConnection),
          provider: activeAiConnection?.saglayici,
          model: activeAiConnection?.seciliModel,
          apiKey: activeAiConnection?.useServerKey ? undefined : demoRawApiKey,
          useServerKey: Boolean(activeAiConnection?.useServerKey),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Mini quiz oluşturulamadı.');
      }
      if (data.modelUsed) {
        setLastModelUsed(data.modelUsed);
      }
      return data as MiniQuizResult;
    },
    [activeAiConnection, authFetch, authMode, demoRawApiKey]
  );

  // Madde 9: Öğretmen İçin AI Ödev Ön Değerlendirme & Grup Zayıf Konu Haritası
  const analyzeAssignmentWithAi = useCallback(
    async (params: {
      odevId: number;
      baslik: string;
      aciklama?: string | null;
      submissions: ClassAssignmentSubmission[];
      useAi?: boolean;
    }): Promise<AssignmentAiReviewResult> => {
      if (authMode === 'supabase') {
        const res = await authFetch(
          `/api/class-groups/assignments/${params.odevId}/ai-review`,
          {
            method: 'POST',
            body: JSON.stringify({
              useAi: Boolean(params.useAi && activeAiConnection),
              model: activeAiConnection?.seciliModel,
              useServerKey: Boolean(activeAiConnection?.useServerKey),
            }),
          }
        );
        return res.review as AssignmentAiReviewResult;
      }

      const res = await fetch('/api/class-groups/ai-review-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          odevId: params.odevId,
          baslik: params.baslik,
          aciklama: params.aciklama ?? null,
          submissions: params.submissions,
          useAi: Boolean(params.useAi && activeAiConnection),
          provider: activeAiConnection?.saglayici,
          model: activeAiConnection?.seciliModel,
          apiKey: activeAiConnection?.useServerKey ? undefined : demoRawApiKey,
          useServerKey: Boolean(activeAiConnection?.useServerKey),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'AI ödev ön değerlendirmesi yapılamadı.');
      }
      return data.review as AssignmentAiReviewResult;
    },
    [activeAiConnection, authFetch, authMode, demoRawApiKey]
  );

  // Madde 10: Veli-Öğrenci Haftalık Hedef Sözleşmesi
  const saveGoalContract = useCallback(
    async (input: {
      ogrenciUserId: number;
      haftalikOdakHedefDk?: number;
      haftalikBlokHedef?: number;
      ogrenciNotu?: string;
      veliNotu?: string;
      ogrenciOnayi?: boolean;
      veliOnayi?: boolean;
    }): Promise<ParentGoalContract> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/goal-contracts', {
          method: 'PUT',
          body: JSON.stringify(input),
        });
        const contract = res.contract as ParentGoalContract;
        if (profile?.rol === 'ogrenci') {
          setGoalContract(contract);
        } else {
          setLinkedStudents((prev) =>
            prev.map((s) =>
              s.ogrenciUserId === input.ogrenciUserId ? { ...s, goalContract: contract } : s
            )
          );
        }
        setStatusNotice('Haftalık hedef sözleşmesi kaydedildi.');
        return contract;
      }

      const existing =
        profile?.rol === 'ogrenci'
          ? goalContract
          : linkedStudents.find((s) => s.ogrenciUserId === input.ogrenciUserId)?.goalContract ?? null;

      const updated: ParentGoalContract = {
        sozlesmeId: existing?.sozlesmeId ?? Date.now(),
        ogrenciUserId: input.ogrenciUserId,
        veliUserId: existing?.veliUserId ?? (profile?.rol === 'veli' ? profile.id : null),
        haftalikOdakHedefDk:
          input.haftalikOdakHedefDk ?? existing?.haftalikOdakHedefDk ?? 600,
        haftalikBlokHedef:
          input.haftalikBlokHedef ?? existing?.haftalikBlokHedef ?? 12,
        ogrenciNotu:
          input.ogrenciNotu !== undefined ? input.ogrenciNotu : existing?.ogrenciNotu ?? '',
        veliNotu:
          input.veliNotu !== undefined ? input.veliNotu : existing?.veliNotu ?? '',
        ogrenciOnayi:
          input.ogrenciOnayi !== undefined
            ? input.ogrenciOnayi
            : existing?.ogrenciOnayi ?? true,
        veliOnayi:
          input.veliOnayi !== undefined ? input.veliOnayi : existing?.veliOnayi ?? false,
        updatedAt: new Date().toISOString(),
      };

      if (profile?.rol === 'ogrenci') {
        setGoalContract(updated);
      } else {
        setLinkedStudents((prev) =>
          prev.map((s) =>
            s.ogrenciUserId === input.ogrenciUserId ? { ...s, goalContract: updated } : s
          )
        );
      }
      setStatusNotice('Haftalık hedef sözleşmesi kaydedildi.');
      return updated;
    },
    [authFetch, authMode, goalContract, linkedStudents, profile?.id, profile?.rol, setErrorMessage, setStatusNotice]
  );

  // Veli-Öğrenci Bağlantı Kodu İşlemleri
  const generateParentCode = useCallback(async () => {
    setErrorMessage(null);
    if (authMode === 'supabase') {
      const res = await authFetch('/api/student/parent-code', { method: 'POST' });
      setParentInvite(res.invite);
      setStatusNotice('15 dakika geçerli 6 haneli veli bağlantı kodu üretildi.');
      return;
    }
    const record = createDemoParentInviteRecord({
      student: {
        id: profile?.id ?? 1,
        adSoyad: profile?.adSoyad ?? 'Deniz Yılmaz',
        sinifDuzeyi: profile?.sinifDuzeyi ?? '11. Sınıf',
        hedefSinav: profile?.hedefSinav ?? 'YKS (TYT + AYT)',
        gunlukHedefDk: profile?.gunlukHedefDk ?? 150,
      },
    });
    saveDemoParentInvite(record);
    setParentInvite({
      baglantiId: record.baglantiId,
      davetKodu: record.davetKodu,
      kodSonGecerlilik: record.kodSonGecerlilik,
      onayDurumu: 'bekliyor',
    });
    setStatusNotice(
      `15 dakika geçerli 6 haneli veli bağlantı kodu üretildi: ${record.davetKodu}`
    );
  }, [
    authFetch,
    authMode,
    profile?.adSoyad,
    profile?.gunlukHedefDk,
    profile?.hedefSinav,
    profile?.id,
    profile?.sinifDuzeyi,
    setErrorMessage,
    setStatusNotice,
  ]);

  const revokeParentLink = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/student/parent-links/${baglantiId}`, {
          method: 'DELETE',
        });
        setParentInvite(res.activeInvite ?? null);
        setApprovedParents(res.approvedParents ?? []);
        setHasLinkedParent((res.approvedParents ?? []).length > 0);
        return;
      }
      setParentInvite(null);
      setApprovedParents((prev) => {
        const next = prev.filter((p) => p.baglantiId !== baglantiId);
        setHasLinkedParent(next.length > 0);
        return next;
      });
    },
    [authFetch, authMode, setErrorMessage]
  );

  const unlinkStudentFromParent = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/parent/students/${baglantiId}`, {
          method: 'DELETE',
        });
        setLinkedStudents(res.students ?? []);
        if (Array.isArray(res.requests)) {
          setPendingFocusApprovals(res.requests);
        }
        if (Array.isArray(res.history)) {
          setApprovalHistory(res.history);
        }
        setStatusNotice('Öğrenci bağlantısı kaldırıldı.');
        return;
      }

      const unlinked = unlinkStudentFromParentState({
        linkedStudents,
        pendingApprovals: pendingFocusApprovals,
        baglantiId,
      });
      setLinkedStudents(unlinked.nextLinkedStudents);
      setPendingFocusApprovals(unlinked.nextPendingApprovals);
      if (unlinked.removedStudent) {
        const stillLinkedSame = unlinked.nextLinkedStudents.some(
          (s) => s.ogrenciUserId === unlinked.removedStudent!.ogrenciUserId
        );
        if (!stillLinkedSame) {
          setApprovalHistory((prev) =>
            prev.filter((r) => r.ogrenciUserId !== unlinked.removedStudent!.ogrenciUserId)
          );
        }
        setStatusNotice(`${unlinked.removedStudent.adSoyad} bağlantısı kaldırıldı.`);
      }
    },
    [authFetch, authMode, linkedStudents, pendingFocusApprovals, setErrorMessage, setStatusNotice]
  );

  const redeemParentCode = useCallback(
    async (code: string) => {
      setErrorMessage(null);
      setIsBusy(true);
      try {
        if (authMode === 'supabase') {
          const res = await authFetch('/api/parent/link', {
            method: 'POST',
            body: JSON.stringify({ code: code.trim() }),
          });
          setLinkedStudents(res.students ?? []);
          setStatusNotice('Öğrenci hesabı başarıyla bağlandı.');
          return;
        }

        const records = loadDemoParentInvites();
        const outcome = redeemDemoParentInviteRecord({
          records,
          code,
        });
        if (!outcome.ok) {
          throw new Error(outcome.error);
        }
        writeDemoParentInvites(outcome.updatedRecords);

        const templateStudent = createDemoState(new Date(), 'veli').linkedStudents[0];
        setLinkedStudents((prev) => {
          const sameIdDifferentName = prev.some(
            (s) =>
              s.ogrenciUserId === outcome.record.ogrenciUserId &&
              s.adSoyad !== outcome.record.adSoyad
          );
          const resolvedStudentId = sameIdDifferentName
            ? outcome.record.baglantiId
            : outcome.record.ogrenciUserId;

          const newStudentSummary: ParentStudentSummary = {
            ...templateStudent,
            baglantiId: outcome.record.baglantiId,
            ogrenciUserId: resolvedStudentId,
            adSoyad: outcome.record.adSoyad,
            sinifDuzeyi: outcome.record.sinifDuzeyi,
            hedefSinav: outcome.record.hedefSinav,
            gunlukHedefDk: outcome.record.gunlukHedefDk,
            haftalikHedefDk: Math.max(60, outcome.record.gunlukHedefDk * 7),
            goalContract: templateStudent.goalContract
              ? { ...templateStudent.goalContract, ogrenciUserId: resolvedStudentId }
              : null,
          };

          const remaining = prev.filter((s) => s.ogrenciUserId !== resolvedStudentId);
          return [newStudentSummary, ...remaining];
        });
        setStatusNotice(`${outcome.record.adSoyad} veli paneline başarıyla bağlandı.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Kod doğrulanamadı.');
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  // D1: Sosyal Odak Odaları
  const createRoom = useCallback(
    async (odaAdi: string): Promise<FocusRoomDetail | null> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/rooms', {
          method: 'POST',
          body: JSON.stringify({ odaAdi }),
        });
        setFocusRooms((prev) => [res.room, ...prev]);
        setStatusNotice(`"${odaAdi}" odak odası kuruldu.`);
        return res.room as FocusRoomDetail;
      }
      const newRoomId = Date.now();
      const code = `ODA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const newRoom: FocusRoomDetail = {
        odaId: newRoomId,
        kurucuUserId: profile?.id ?? 1,
        odaAdi: odaAdi.trim(),
        davetKodu: code,
        durum: 'aktif',
        createdAt: new Date().toISOString(),
        myRole: 'kurucu',
        myStatus: 'onaylandi',
        members: [
          {
            id: newRoomId,
            odaId: newRoomId,
            userId: profile?.id ?? 1,
            adSoyad: profile?.adSoyad ?? 'Öğrenci',
            rol: 'kurucu',
            onayDurumu: 'onaylandi',
            susturulduMu: false,
          },
        ],
        messages: [
          {
            mesajId: newRoomId,
            odaId: newRoomId,
            userId: null,
            gonderenTipi: 'sistem',
            gonderenAd: 'TimeCoach AI Katılımcı',
            icerik: `"${odaAdi}" odak odası açıldı. @ai yazarak soru sorabilirsiniz.`,
            createdAt: new Date().toISOString(),
          },
        ],
      };
      setFocusRooms((prev) => [newRoom, ...prev]);
      setStatusNotice(`"${odaAdi}" odak odası kuruldu.`);
      return newRoom;
    },
    [authFetch, authMode, profile?.adSoyad, profile?.id]
  );

  const joinRoomByCode = useCallback(
    async (davetKodu: string): Promise<FocusRoomDetail | null> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/rooms/join', {
          method: 'POST',
          body: JSON.stringify({ davetKodu }),
        });
        setFocusRooms((prev) => [
          res.room,
          ...prev.filter((r) => r.odaId !== res.room.odaId),
        ]);
        setStatusNotice('Odaya katılım isteği gönderildi (kurucu onayı bekleniyor).');
        return res.room as FocusRoomDetail;
      }
      const matched = focusRooms.find(
        (r) => r.davetKodu.toUpperCase() === davetKodu.trim().toUpperCase()
      );
      setStatusNotice('Demo modunda mevcut odak odaları listede gösterilir.');
      return matched ?? null;
    },
    [authFetch, authMode, focusRooms]
  );

  const moderateRoom = useCallback(
    async (
      odaId: number,
      targetUserId: number,
      action: 'approve' | 'reject' | 'mute' | 'unmute' | 'kick'
    ) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/rooms/${odaId}/moderate`, {
          method: 'POST',
          body: JSON.stringify({ targetUserId, action }),
        });
        if (res.room) {
          setFocusRooms((prev) =>
            prev.map((r) => (r.odaId === odaId ? res.room : r))
          );
        }
        return;
      }
      setFocusRooms((prev) =>
        prev.map((r) => {
          if (r.odaId !== odaId) return r;
          const updatedMembers = r.members
            .map((m) => {
              if (m.userId !== targetUserId) return m;
              if (action === 'approve') return { ...m, onayDurumu: 'onaylandi' as const };
              if (action === 'mute') return { ...m, susturulduMu: true };
              if (action === 'unmute') return { ...m, susturulduMu: false };
              return { ...m, onayDurumu: 'engellendi' as const };
            })
            .filter((m) => m.onayDurumu !== 'engellendi');
          return { ...r, members: updatedMembers };
        })
      );
      setStatusNotice('Oda moderasyon işlemi uygulandı.');
    },
    [authFetch, authMode]
  );

  const sendRoomMessage = useCallback(
    async (odaId: number, icerik: string, askAi: boolean) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/rooms/${odaId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ icerik, askAi }),
        });
        if (res.room) {
          setFocusRooms((prev) =>
            prev.map((r) => (r.odaId === odaId ? res.room : r))
          );
        }
        return;
      }
      const userMsg = {
        mesajId: Date.now(),
        odaId,
        userId: profile?.id ?? 1,
        gonderenTipi: 'kullanici' as const,
        gonderenAd: profile?.adSoyad ?? 'Öğrenci',
        icerik: icerik.trim(),
        createdAt: new Date().toISOString(),
      };
      setFocusRooms((prev) =>
        prev.map((r) =>
          r.odaId === odaId ? { ...r, messages: [...r.messages, userMsg] } : r
        )
      );
      if (askAi || icerik.trim().toLowerCase().startsWith('@ai')) {
        let aiText =
          'AI katılımcının canlı yanıt verebilmesi için Profilim ayarlarından bir AI sağlayıcısı bağlayabilirsin.';
        if (activeAiConnection && (demoRawApiKey || activeAiConnection.useServerKey)) {
          try {
            aiText = await askFocusCoachQuestion({
              question: icerik.replace(/^@ai\s*/i, '').trim() || icerik,
              subject: 'Ortak Çalışma Odası',
            });
          } catch (err) {
            aiText = err instanceof Error ? err.message : aiText;
          }
        }
        setFocusRooms((prev) =>
          prev.map((r) =>
            r.odaId === odaId
              ? {
                  ...r,
                  messages: [
                    ...r.messages,
                    {
                      mesajId: Date.now() + 1,
                      odaId,
                      userId: null,
                      gonderenTipi: 'ai',
                      gonderenAd: 'AI Katılımcı',
                      icerik: aiText,
                      createdAt: new Date().toISOString(),
                    },
                  ],
                }
              : r
          )
        );
      }
    },
    [activeAiConnection, askFocusCoachQuestion, authFetch, authMode, demoRawApiKey, profile?.adSoyad, profile?.id]
  );

  const reportRoomMember = useCallback(
    async (odaId: number, hedefUserId: number, neden: string) => {
      if (authMode === 'supabase') {
        await authFetch(`/api/rooms/${odaId}/report`, {
          method: 'POST',
          body: JSON.stringify({ hedefUserId, neden }),
        });
      }
      setStatusNotice('Şikayet kaydı güvenli şekilde iletildi.');
    },
    [authFetch, authMode]
  );

  // D4: Sınıf / Dershane Grupları
  const createGroup = useCallback(
    async (grupAdi: string) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/groups', {
          method: 'POST',
          body: JSON.stringify({ grupAdi }),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice(`"${grupAdi}" sınıf grubu oluşturuldu.`);
        return;
      }
      const newGrp: ClassGroupSummary = {
        grupId: Date.now(),
        ogretmenUserId: profile?.id ?? 1,
        ogretmenAdSoyad: profile?.adSoyad ?? 'Öğretmen',
        grupAdi: grupAdi.trim(),
        davetKodu: `SNF-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        uyeSayisi: 0,
        uyeler: [],
        createdAt: new Date().toISOString(),
        announcements: [],
        assignments: [],
      };
      setClassGroups((prev) => [newGrp, ...prev]);
      setStatusNotice(`"${grupAdi}" sınıf grubu oluşturuldu.`);
    },
    [authFetch, authMode, profile?.adSoyad, profile?.id]
  );

  const updateGroup = useCallback(
    async (grupId: number, grupAdi: string) => {
      setErrorMessage(null);
      const cleanName = grupAdi.trim();
      if (!cleanName) {
        throw new Error('Sınıf grubu adı zorunludur.');
      }
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${grupId}`, {
          method: 'PATCH',
          body: JSON.stringify({ grupAdi: cleanName }),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice(`Sınıf adı "${cleanName}" olarak güncellendi.`);
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) => (g.grupId === grupId ? { ...g, grupAdi: cleanName } : g))
      );
      setStatusNotice(`Sınıf adı "${cleanName}" olarak güncellendi.`);
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const deleteGroup = useCallback(
    async (grupId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${grupId}`, {
          method: 'DELETE',
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Sınıf grubu ve bağlı kayıtlar silindi.');
        return;
      }
      setClassGroups((prev) => prev.filter((g) => g.grupId !== grupId));
      setStatusNotice('Sınıf grubu silindi.');
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const removeStudentFromGroup = useCallback(
    async (grupId: number, ogrenciUserId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${grupId}/members/${ogrenciUserId}`, {
          method: 'DELETE',
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Öğrenci sınıf listesinden çıkarıldı.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) => {
          if (g.grupId !== grupId) return g;
          const nextMembers = (g.uyeler ?? []).filter((m) => m.userId !== ogrenciUserId);
          return {
            ...g,
            uyeler: nextMembers,
            uyeSayisi: g.uyeler ? nextMembers.length : Math.max(0, g.uyeSayisi - 1),
          };
        })
      );
      setStatusNotice('Öğrenci sınıf listesinden çıkarıldı.');
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const fetchTeacherPilotStatsForGroup = useCallback(
    async (grupId?: number | 'all') => {
      if (authMode !== 'supabase') return;
      const query = typeof grupId === 'number' ? `?grupId=${grupId}` : '';
      const res = await authFetch(`/api/teacher/pilot-stats${query}`);
      setTeacherStats(res.stats ?? null);
    },
    [authFetch, authMode]
  );

  const joinGroupByCode = useCallback(
    async (davetKodu: string) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/groups/join', {
          method: 'POST',
          body: JSON.stringify({ davetKodu }),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Sınıf grubuna katıldın.');
        return;
      }
      setStatusNotice(`Demo sınıf grubuna (${davetKodu.toUpperCase()}) katıldın.`);
    },
    [authFetch, authMode]
  );

  const createAssignment = useCallback(
    async (params: {
      grupId: number;
      baslik: string;
      aciklama?: string;
      dosyaUrl?: string | null;
      dosyaAdi?: string | null;
      sonTarih?: string | null;
    }) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${params.grupId}/assignments`, {
          method: 'POST',
          body: JSON.stringify(params),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Ödev / test sınıfa atandı.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) =>
          g.grupId === params.grupId
            ? {
                ...g,
                assignments: [
                  {
                    odevId: Date.now(),
                    grupId: params.grupId,
                    baslik: params.baslik,
                    aciklama: params.aciklama ?? null,
                    dosyaUrl: params.dosyaUrl ?? null,
                    dosyaAdi: params.dosyaAdi ?? null,
                    sonTarih: params.sonTarih ?? null,
                    createdAt: new Date().toISOString(),
                    submissions: [],
                  },
                  ...g.assignments,
                ],
              }
            : g
        )
      );
      setStatusNotice('Ödev / test sınıfa atandı.');
    },
    [authFetch, authMode]
  );

  const updateAssignment = useCallback(
    async (params: {
      odevId: number;
      baslik: string;
      aciklama?: string | null;
      sonTarih?: string | null;
    }) => {
      setErrorMessage(null);
      const cleanTitle = params.baslik.trim();
      if (!cleanTitle) {
        throw new Error('Ödev başlığı zorunludur.');
      }
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/assignments/${params.odevId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            baslik: cleanTitle,
            aciklama: params.aciklama?.trim() || null,
            sonTarih: params.sonTarih ?? null,
          }),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Ödev bilgileri güncellendi.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) => ({
          ...g,
          assignments: g.assignments.map((a) =>
            a.odevId === params.odevId
              ? {
                  ...a,
                  baslik: cleanTitle,
                  aciklama: params.aciklama?.trim() || null,
                  sonTarih: params.sonTarih ?? null,
                }
              : a
          ),
        }))
      );
      setStatusNotice('Ödev bilgileri güncellendi.');
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const deleteAssignment = useCallback(
    async (odevId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/assignments/${odevId}`, {
          method: 'DELETE',
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Ödev silindi.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) => ({
          ...g,
          assignments: g.assignments.filter((a) => a.odevId !== odevId),
        }))
      );
      setStatusNotice('Ödev silindi.');
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const submitAssignment = useCallback(
    async (params: {
      odevId: number;
      cevapMetni?: string;
      cevapDosyaUrl?: string | null;
      cevapDosyaAdi?: string | null;
    }) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/assignments/${params.odevId}/submit`, {
          method: 'POST',
          body: JSON.stringify(params),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Ödev yanıtın öğretmenine iletildi.');
        return;
      }
      const submission = {
        cevapId: Date.now(),
        odevId: params.odevId,
        ogrenciUserId: profile?.id ?? 1,
        ogrenciAdSoyad: profile?.adSoyad ?? 'Öğrenci',
        cevapMetni: params.cevapMetni ?? null,
        cevapDosyaUrl: params.cevapDosyaUrl ?? null,
        cevapDosyaAdi: params.cevapDosyaAdi ?? null,
        notPuan: null,
        ogretmenGeriBildirimi: null,
        createdAt: new Date().toISOString(),
      };
      setClassGroups((prev) =>
        prev.map((g) => ({
          ...g,
          assignments: g.assignments.map((a) =>
            a.odevId === params.odevId ? { ...a, mySubmission: submission } : a
          ),
        }))
      );
      setStatusNotice('Ödev yanıtın öğretmenine iletildi.');
    },
    [authFetch, authMode, profile?.adSoyad, profile?.id]
  );

  const gradeSubmission = useCallback(
    async (cevapId: number, notPuan: string, ogretmenGeriBildirimi: string) => {
      setErrorMessage(null);
      const validation = validateTeacherGradeInput(notPuan, ogretmenGeriBildirimi);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        throw new Error(validation.error);
      }

      if (authMode === 'supabase') {
        const res = await authFetch(`/api/submissions/${cevapId}/grade`, {
          method: 'POST',
          body: JSON.stringify({
            notPuan: validation.notPuan,
            ogretmenGeriBildirimi: validation.ogretmenGeriBildirimi,
          }),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Not ve geri bildirim kaydedildi.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) => ({
          ...g,
          assignments: g.assignments.map((a) => ({
            ...a,
            submissions: a.submissions?.map((s) =>
              s.cevapId === cevapId
                ? {
                    ...s,
                    notPuan: validation.notPuan,
                    ogretmenGeriBildirimi: validation.ogretmenGeriBildirimi,
                  }
                : s
            ),
          })),
        }))
      );
      setStatusNotice('Not ve geri bildirim kaydedildi.');
    },
    [authFetch, authMode, setErrorMessage, setStatusNotice]
  );

  const controlRoomTimer = useCallback(
    async (
      odaId: number,
      action: 'start' | 'pause' | 'reset' | 'switch_phase',
      focusMinutes = 50,
      breakMinutes = 10
    ) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/rooms/${odaId}/timer`, {
          method: 'POST',
          body: JSON.stringify({ action, focusMinutes, breakMinutes }),
        });
        if (res.timer) {
          setFocusRooms((prev) =>
            prev.map((r) => (r.odaId === odaId ? { ...r, timer: res.timer } : r))
          );
        }
        return;
      }

      const nowMs = Date.now();
      setFocusRooms((prev) =>
        prev.map((r) => {
          if (r.odaId !== odaId) return r;
          const current = r.timer ?? buildDemoRoomTimer(odaId);
          const safeFocus = Math.max(15, Math.min(90, Math.round(focusMinutes)));
          const safeBreak = Math.max(5, Math.min(30, Math.round(breakMinutes)));
          const approvedCount = r.members.filter((m) => m.onayDurumu === 'onaylandi').length;

          let next: RoomTimerState = current;
          if (action === 'start') {
            const rem =
              current.status === 'paused'
                ? Math.max(1, current.remainingSecondsOnPause)
                : (current.phase === 'odak' ? safeFocus : safeBreak) * 60;
            next = {
              odaId,
              status: 'running',
              phase: current.phase,
              focusMinutes: safeFocus,
              breakMinutes: safeBreak,
              remainingSecondsOnPause: rem,
              phaseEndsAt: new Date(nowMs + rem * 1000).toISOString(),
              startedByName: profile?.adSoyad ?? 'Öğrenci',
              activeParticipantCount: Math.max(1, approvedCount),
              updatedAt: new Date(nowMs).toISOString(),
            };
          } else if (action === 'pause') {
            const rem =
              current.status === 'running' && current.phaseEndsAt
                ? Math.max(0, Math.ceil((new Date(current.phaseEndsAt).getTime() - nowMs) / 1000))
                : current.remainingSecondsOnPause;
            next = {
              ...current,
              status: 'paused',
              focusMinutes: safeFocus,
              breakMinutes: safeBreak,
              remainingSecondsOnPause: rem,
              phaseEndsAt: null,
              activeParticipantCount: Math.max(1, approvedCount),
              updatedAt: new Date(nowMs).toISOString(),
            };
          } else if (action === 'switch_phase') {
            const nextPhase = current.phase === 'odak' ? 'mola' : 'odak';
            const rem = (nextPhase === 'odak' ? safeFocus : safeBreak) * 60;
            next = {
              odaId,
              status: 'idle',
              phase: nextPhase,
              focusMinutes: safeFocus,
              breakMinutes: safeBreak,
              remainingSecondsOnPause: rem,
              phaseEndsAt: null,
              startedByName: profile?.adSoyad ?? 'Öğrenci',
              activeParticipantCount: Math.max(1, approvedCount),
              updatedAt: new Date(nowMs).toISOString(),
            };
          } else {
            const rem = (current.phase === 'odak' ? safeFocus : safeBreak) * 60;
            next = {
              odaId,
              status: 'idle',
              phase: current.phase,
              focusMinutes: safeFocus,
              breakMinutes: safeBreak,
              remainingSecondsOnPause: rem,
              phaseEndsAt: null,
              startedByName: profile?.adSoyad ?? 'Öğrenci',
              activeParticipantCount: Math.max(1, approvedCount),
              updatedAt: new Date(nowMs).toISOString(),
            };
          }
          return { ...r, timer: next };
        })
      );
    },
    [authFetch, authMode, profile?.adSoyad, setErrorMessage]
  );

  const createClassAnnouncement = useCallback(
    async (params: {
      grupId: number;
      baslik: string;
      icerik: string;
      oncelik: 'normal' | 'sinav_hatirlatma';
    }) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${params.grupId}/announcements`, {
          method: 'POST',
          body: JSON.stringify(params),
        });
        setClassGroups(res.groups ?? []);
        setStatusNotice('Sınıf duyurusu sabitlendi.');
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) =>
          g.grupId === params.grupId
            ? {
                ...g,
                announcements: [
                  {
                    duyuruId: Date.now(),
                    grupId: params.grupId,
                    yazarAdSoyad: profile?.adSoyad ?? 'Öğretmen',
                    baslik: params.baslik.trim(),
                    icerik: params.icerik.trim(),
                    oncelik: params.oncelik,
                    pinned: true,
                    createdAt: new Date().toISOString(),
                  },
                  ...(g.announcements ?? []),
                ],
              }
            : g
        )
      );
      setStatusNotice('Sınıf duyurusu sabitlendi.');
    },
    [authFetch, authMode, profile?.adSoyad, setErrorMessage, setStatusNotice]
  );

  const deleteClassAnnouncement = useCallback(
    async (grupId: number, duyuruId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/groups/${grupId}/announcements/${duyuruId}`, {
          method: 'DELETE',
        });
        setClassGroups(res.groups ?? []);
        return;
      }
      setClassGroups((prev) =>
        prev.map((g) =>
          g.grupId === grupId
            ? {
                ...g,
                announcements: (g.announcements ?? []).filter((a) => a.duyuruId !== duyuruId),
              }
            : g
        )
      );
    },
    [authFetch, authMode, setErrorMessage]
  );

  // Akademik Araç Seti aksiyonları (Deneme Sınavları, Yanlış Kutusu, Müfredat, Sınav Takvimi)
  const addTrialExam = useCallback(
    (input: {
      sinavAdi: string;
      sinavTipi: TrialExamType;
      tarih: string;
      rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
    }) => {
      const record = buildTrialExamRecord({
        id: `exam-${Date.now()}`,
        sinavAdi: input.sinavAdi,
        sinavTipi: input.sinavTipi,
        tarih: input.tarih,
        rows: input.rows,
      });
      persistAcademicState((prev) => ({
        ...prev,
        trialExams: [...prev.trialExams, record],
      }));
      setStatusNotice(`${record.sinavAdi} kaydedildi (Toplam ${record.toplamNet} net).`);
      return record;
    },
    [persistAcademicState, setStatusNotice]
  );

  const deleteTrialExam = useCallback(
    (examId: string) => {
      persistAcademicState((prev) => ({
        ...prev,
        trialExams: prev.trialExams.filter((e) => e.id !== examId),
      }));
    },
    [persistAcademicState]
  );

  const updateTargetNet = useCallback(
    (hedefNet: number | null) => {
      const normalized =
        hedefNet !== null && Number.isFinite(hedefNet)
          ? Math.max(0, Math.min(160, Math.round(hedefNet * 100) / 100))
          : null;
      persistAcademicState((prev) => ({
        ...prev,
        hedefNet: normalized,
      }));
      setStatusNotice(
        normalized !== null
          ? `Hedef net ${normalized} olarak güncellendi.`
          : 'Hedef net kaldırıldı.'
      );
    },
    [persistAcademicState, setStatusNotice]
  );

  const addMistakeCard = useCallback(
    (input: {
      dersAdi: string;
      konu: string;
      hataNedeni: MistakeReason;
      notMetni: string;
      gorselUrl?: string | null;
    }) => {
      const card = createMistakeCard({
        id: `mistake-${Date.now()}`,
        ...input,
      });
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: [card, ...prev.mistakeCards],
      }));
      setStatusNotice(
        `Yanlış soru kaydedildi; ilk tekrar tarihi ${card.nextReviewDate} olarak ayarlandı.`
      );
      return card;
    },
    [persistAcademicState, setStatusNotice]
  );

  const advanceMistakeCard = useCallback(
    (cardId: string) => {
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: prev.mistakeCards.map((c) =>
          c.id === cardId ? advanceMistakeReviewStage(c) : c
        ),
      }));
      setStatusNotice('Aralıklı tekrar adımı güncellendi.');
    },
    [persistAcademicState, setStatusNotice]
  );

  const deleteMistakeCard = useCallback(
    (cardId: string) => {
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: prev.mistakeCards.filter((c) => c.id !== cardId),
      }));
    },
    [persistAcademicState]
  );

  const scheduleMistakeReviewBlock = useCallback(
    async (cardId: string) => {
      const card = academicState.mistakeCards.find((c) => c.id === cardId);
      if (!card) return;
      const draft = buildSpacedReviewBlockDraft(card);
      await addStudyBlock(draft);
    },
    [academicState.mistakeCards, addStudyBlock]
  );

  const updateCurriculumTopicStatus = useCallback(
    (topicId: string, status: CurriculumTopicStatus) => {
      persistAcademicState((prev) => ({
        ...prev,
        curriculumStatus: {
          ...prev.curriculumStatus,
          [topicId]: status,
        },
      }));
    },
    [persistAcademicState]
  );

  const addExamEvent = useCallback(
    (input: Omit<ExamCalendarEvent, 'id'>) => {
      const nextEv: ExamCalendarEvent = {
        ...input,
        id: `exam-ev-${Date.now()}`,
      };
      persistAcademicState((prev) => ({
        ...prev,
        examEvents: [...prev.examEvents, nextEv],
      }));
      setStatusNotice(`"${nextEv.baslik}" sınav takvimine eklendi.`);
    },
    [persistAcademicState, setStatusNotice]
  );

  const deleteExamEvent = useCallback(
    (eventId: string) => {
      persistAcademicState((prev) => ({
        ...prev,
        examEvents: prev.examEvents.filter((ev) => ev.id !== eventId),
      }));
    },
    [persistAcademicState]
  );

  const applyLiveCoachSync = useCallback(
    (payload: {
      profile?: UserProfile;
      blocks?: StudyBlock[];
      summary?: string;
    }) => {
      if (payload.profile) {
        setProfile(payload.profile);
      }
      if (payload.blocks) {
        setBlocks(payload.blocks);
      }
      if (payload.summary) {
        setStatusNotice(payload.summary);
      }
    },
    []
  );

  return {
    authMode,
    profile,
    blocks,
    sessions,
    coachLogs,
    apiConnections,
    activeAiConnection,
    serverGeminiConfigured,
    lastModelUsed,
    nvidiaModels,
    hasLinkedParent,
    pendingFocusApprovals,
    approvalHistory,
    parentInvite,
    approvedParents,
    linkedStudents,
    teacherStats,
    guideMessages,
    presetMessages,
    focusRooms,
    classGroups,
    academicState,
    goalContract,
    showOnboardingWizard,
    setShowOnboardingWizard,
    analysis,
    isBusy,
    errorMessage,
    statusNotice,
    clearNotice,
    clearError,
    clearAllNotifications,
    enterDemoMode,
    signInWithGoogle,

    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    logout,
    resetDemoData,
    exportMyData,
    deleteMyAccount,
    saveProfileInfo,
    saveProfileAndGeneratePlan,
    updateFocusSound,
    addStudyBlock,
    updateStudyBlock,
    removeStudyBlock,
    completeFocusSession,
    resolveParentFocusApproval,
    testAiConnection,
    loadNvidiaModels,
    saveAiConnection,
    connectServerGemini,
    updateAiConnectionModel,
    activateAiConnection,
    removeAiConnection,
    requestAiCoachMessage,
    respondToCoachLog,
    sendGuideCommand,
    askFocusCoachQuestion,
    generateMiniQuiz,
    analyzeAssignmentWithAi,
    saveGoalContract,
    applyLiveCoachSync,
    accessToken: supabaseSession?.access_token ?? null,
    demoGeminiApiKey:
      activeAiConnection?.saglayici === 'gemini' && !activeAiConnection.useServerKey
        ? demoRawApiKey
        : null,
    generateParentCode,
    revokeParentLink,
    unlinkStudentFromParent,
    redeemParentCode,
    createRoom,
    joinRoomByCode,
    moderateRoom,
    sendRoomMessage,
    reportRoomMember,
    controlRoomTimer,
    createGroup,
    updateGroup,
    deleteGroup,
    removeStudentFromGroup,
    fetchTeacherPilotStatsForGroup,
    joinGroupByCode,
    createAssignment,
    updateAssignment,
    deleteAssignment,
    submitAssignment,
    gradeSubmission,
    createClassAnnouncement,
    deleteClassAnnouncement,
    addTrialExam,
    deleteTrialExam,
    updateTargetNet,
    addMistakeCard,
    advanceMistakeCard,
    deleteMistakeCard,
    scheduleMistakeReviewBlock,
    updateCurriculumTopicStatus,
    addExamEvent,
    deleteExamEvent,
    defaultAvailability: DEFAULT_AVAILABILITY,
  };
}
