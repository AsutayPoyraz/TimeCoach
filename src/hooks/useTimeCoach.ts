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
  FamilyBusyWindow,
  FocusApprovalRequest,
  FocusRoomDetail,
  FocusSelfReflection,
  FocusSession,
  FocusSoundType,
  GuideMessage,
  InteractiveQuizAttempt,
  MiniQuizResult,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  ParentAutonomyLevel,
  ParentGoalContract,
  ParentLinkInvite,
  ParentStudentSummary,
  ParentTeacherMessage,
  PresetMessage,
  RoomTimerState,
  ScheduleOperation,
  StructuredQuizPayload,
  StudyBlock,
  TeacherMicroIntervention,
  TeacherPilotStats,
  TeacherStudentDetail,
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
  buildDemoRoomTimer,
} from '../utils/academicSeed';
import {
  createInitialDemoSnapshot,
  DEFAULT_AVAILABILITY,
} from '../utils/demoSeed';
import { buildCoachRecoveryBlock, generateWeeklySchedule } from '../utils/planner';
import { analyzeLast7Days } from '../utils/coach';
import { applyScheduleOperations } from '../utils/guide';
import { buildKvkkExportPayload } from '../utils/security';
import {
  buildHeuristicMistakeExtractionFromHint,
  checkGoalReachedTransition,
  matchCurriculumTopicForMistake,
} from '../utils/smartFeatures';
import {
  applyFocusApprovalAtomic,
  expireTimedOutFocusApprovalAtomic,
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
import {
  appendParentTeacherMessageInWorld,
  approveParentRecoveryInWorld,
  assignStudyBlocksInSharedWorld,
  clearSharedDemoWorld,
  createInitialSharedDemoWorld,
  deliverContractRewardInWorld,
  projectClassGroupsForRole,
  projectStudentSummaryForParent,
  projectTeacherMicroInterventions,
  projectTeacherPilotStats,
  projectTeacherStudentDetail,
  readSharedDemoWorld,
  resolveEffectiveWeeklyGoal,
  SHARED_DEMO_WORLD_KEY,
  writeSharedDemoWorld,
  type SharedDemoWorld,
} from '../utils/crossRoleSync';

import { useNotifications } from './useNotifications';
import {
  awardUserXp,
  awardXpToSupabaseProfile,
  clearClientByokCredentials,
  clearV2LocalStorage,
  getClientByokCredentials,
  getDemoWorldClientId,
  getStoredAutonomyLevel,
  getUserXpBalance,
  hydrateV2FromServer,
  listCelebratedMilestones,
  listFamilyBusyWindows,
  markMilestoneCelebrated,
  registerV2MutationListener,
  saveFamilyBusyWindows,
  saveStoredAutonomyLevel,
  sendParentCheer,
  setClientByokCredentials,
  setV2StorageScope,
  syncExamScheduleToSupabase,
  syncStudyBlockToSupabase,
  V2_DATA_UPDATED_EVENT,
  type V2SyncedState,
} from '../lib/v2Service';
import {
  activateRestDayFreezeInBlocks,
  pickSlotAvoidingFamilyWindows,
  resolveApprovalFromAutonomyLevel,
} from '../utils/roleEnhancements';
import {
  applySM2ToMistakeCard,
  buildSM2ReviewStudyBlockDraft,
} from '../lib/sm2';
import type { LiveStateSyncPayload } from './useGeminiLiveCoach';
import {
  addTeacherTemplate,
  deleteTeacherTemplate,
  importLocalZumreTemplate,
  loadTeacherTemplates,
  mergeCloudTeacherTemplates,
  saveTeacherTemplates,
  shareLocalZumreTemplate,
  type TeacherTemplateItem,
} from '../utils/teacherTemplates';
import { sanitizeRecurringFixedSlots } from '../utils/coachingSuite2';
import {
  enqueueOfflineMutation,
  isLikelyNetworkFailure,
  readOfflineQueue,
  removeOfflineMutation,
} from '../utils/offlineSyncQueue';
import { BACKUP_IMPORTED_EVENT } from '../utils/powerSuiteSync';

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
  focusReflections: [],
  recurringFixedSlots: [],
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
  const [selectedParentStudentId, setSelectedParentStudentId] = useState<number | null>(null);
  const [teacherStats, setTeacherStats] = useState<TeacherPilotStats | null>(null);
  const [teacherMicroInterventions, setTeacherMicroInterventions] = useState<TeacherMicroIntervention[]>([]);
  const [guideMessages, setGuideMessages] = useState<GuideMessage[]>([]);
  const [presetMessages, setPresetMessages] = useState<PresetMessage[]>(PRESET_MESSAGES_100);

  const [focusRooms, setFocusRooms] = useState<FocusRoomDetail[]>([]);
  const [classGroups, setClassGroups] = useState<ClassGroupSummary[]>([]);
  const [teacherTemplates, setTeacherTemplates] = useState<TeacherTemplateItem[]>(() =>
    loadTeacherTemplates()
  );
  const [academicState, setAcademicState] = useState<AcademicToolkitState>(EMPTY_ACADEMIC_STATE);
  const [goalContract, setGoalContract] = useState<ParentGoalContract | null>(null);
  const [parentTeacherMessages, setParentTeacherMessages] = useState<ParentTeacherMessage[]>([]);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [xpTotal, setXpTotal] = useState<number>(140);
  const [requireParentFocusApproval, setRequireParentFocusApprovalState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('timecoach_require_parent_focus_approval_v1') !== 'false';
    } catch {
      return true;
    }
  });
  const [autonomyLevel, setAutonomyLevelState] = useState<ParentAutonomyLevel>(() =>
    getStoredAutonomyLevel()
  );
  const [familyBusyWindows, setFamilyBusyWindowsState] = useState<FamilyBusyWindow[]>(() =>
    listFamilyBusyWindows()
  );
  const [celebratedMilestoneIds, setCelebratedMilestoneIdsState] = useState<string[]>(() =>
    listCelebratedMilestones()
  );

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
  const v2SyncTimerRef = useRef<number | null>(null);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const pendingApprovalsRef = useRef<FocusApprovalRequest[]>([]);
  pendingApprovalsRef.current = pendingFocusApprovals;
  const authModeRef = useRef(authMode);
  authModeRef.current = authMode;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const linkedStudentsRef = useRef(linkedStudents);
  linkedStudentsRef.current = linkedStudents;
  const selectedParentStudentIdRef = useRef<number | null>(selectedParentStudentId);
  selectedParentStudentIdRef.current = selectedParentStudentId;
  const requireApprovalRef = useRef(requireParentFocusApproval);
  requireApprovalRef.current = requireParentFocusApproval;
  const lastV2UpdatedAtRef = useRef<string>('');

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

  const authFetchRef = useRef(authFetch);
  authFetchRef.current = authFetch;
  const mutateDemoWorldRef = useRef<
    (updater: (prev: SharedDemoWorld) => SharedDemoWorld) => SharedDemoWorld
  >(() => createInitialSharedDemoWorld());

  const applyApprovalPrefLocally = useCallback((enabled: boolean) => {
    setRequireParentFocusApprovalState(enabled);
    try {
      window.localStorage.setItem('timecoach_require_parent_focus_approval_v1', String(enabled));
    } catch {
      // yoksay
    }
  }, []);

  const setRequireParentFocusApproval = useCallback(
    (enabled: boolean) => {
      applyApprovalPrefLocally(enabled);
      const nextLevel: ParentAutonomyLevel = enabled ? 'rehberli' : autonomyLevel === 'ozgur' ? 'ozgur' : 'dengeli';
      setAutonomyLevelState(nextLevel);
      saveStoredAutonomyLevel(nextLevel);
      const mode = authModeRef.current;
      const role = profileRef.current?.rol;
      if (mode === 'demo') {
        mutateDemoWorldRef.current((w) => ({
          ...w,
          requireParentFocusApproval: enabled,
          autonomyLevel: nextLevel,
        }));
      } else if (mode === 'supabase' && (role === 'ogrenci' || role === 'veli')) {
        const targetStudentId =
          role === 'veli'
            ? (selectedParentStudentIdRef.current ?? linkedStudentsRef.current[0]?.ogrenciUserId)
            : profileRef.current?.id;
        void authFetchRef
          .current('/api/v2/family-state', {
            method: 'PUT',
            body: JSON.stringify({
              ...(targetStudentId ? { ogrenciUserId: targetStudentId } : {}),
              state: { requireParentFocusApproval: enabled, autonomyLevel: nextLevel },
            }),
          })
          .catch(() => undefined);
      }
    },
    [applyApprovalPrefLocally, autonomyLevel]
  );

  // V2 modüllerindeki (ödül havuzu, veli tebriği, XP, dikkat olayları, güven özeti, aile takvimi, özerklik) değişikliklerini sunucuya taşı
  useEffect(() => {
    const syncLocalV2States = () => {
      setAutonomyLevelState(getStoredAutonomyLevel());
      setFamilyBusyWindowsState(listFamilyBusyWindows());
      setCelebratedMilestoneIdsState(listCelebratedMilestones());
    };
    window.addEventListener(V2_DATA_UPDATED_EVENT, syncLocalV2States);

    const unsubscribe = registerV2MutationListener((snapshot) => {
      const mode = authModeRef.current;
      const role = profileRef.current?.rol;
      if (mode === 'demo') {
        mutateDemoWorldRef.current((w) => ({
          ...w,
          v2FamilyRewards: snapshot.rewards,
          v2ParentCheers: snapshot.cheers,
          v2XpLedger: snapshot.xpLedger,
          v2DistractionEvents: snapshot.distractions,
          v2ParentDigest: snapshot.parentDigest,
          ...(snapshot.familyBusyWindows ? { familyBusyWindows: snapshot.familyBusyWindows } : {}),
          ...(snapshot.autonomyLevel ? { autonomyLevel: snapshot.autonomyLevel } : {}),
          ...(snapshot.celebratedMilestoneIds
            ? { celebratedMilestoneIds: snapshot.celebratedMilestoneIds }
            : {}),
        }));
      } else if (mode === 'supabase' && (role === 'ogrenci' || role === 'veli')) {
        if (v2SyncTimerRef.current !== null) {
          window.clearTimeout(v2SyncTimerRef.current);
        }
        v2SyncTimerRef.current = window.setTimeout(() => {
          const targetStudentId =
            role === 'veli'
              ? (selectedParentStudentIdRef.current ?? linkedStudentsRef.current[0]?.ogrenciUserId)
              : profileRef.current?.id;
          void authFetchRef
            .current('/api/v2/family-state', {
              method: 'PUT',
              body: JSON.stringify({
                ...(targetStudentId ? { ogrenciUserId: targetStudentId } : {}),
                state: {
                  ...snapshot,
                  requireParentFocusApproval: requireApprovalRef.current,
                },
              }),
            })
            .catch(() => undefined);
        }, 120);
      }
    });
    return () => {
      window.removeEventListener(V2_DATA_UPDATED_EVENT, syncLocalV2States);
      unsubscribe();
      if (v2SyncTimerRef.current !== null) {
        window.clearTimeout(v2SyncTimerRef.current);
        v2SyncTimerRef.current = null;
      }
    };
  }, []);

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

  // Öğrenci akademik araç setini kullanıcı bazlı kalıcı depolamada tut (Supabase / çevrimdışı yedek; demo modunda SharedDemoWorld kullanılır)
  useEffect(() => {
    if (!profile?.uid || profile.rol !== 'ogrenci') return;
    if (authMode === 'supabase' || authMode === 'demo') return;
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
          restDayState:
            parsed.restDayState && typeof parsed.restDayState === 'object'
              ? parsed.restDayState
              : undefined,
          focusReflections: Array.isArray(parsed.focusReflections)
            ? parsed.focusReflections
            : [],
          recurringFixedSlots: sanitizeRecurringFixedSlots(parsed.recurringFixedSlots),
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

  const applySharedWorldToRoleState = useCallback(
    (world: SharedDemoWorld, role: UserRole) => {
      setV2StorageScope('demo');
      if (typeof world.requireParentFocusApproval === 'boolean') {
        applyApprovalPrefLocally(world.requireParentFocusApproval);
      }
      hydrateV2FromServer({
        rewards: world.v2FamilyRewards,
        cheers: world.v2ParentCheers,
        xpLedger: world.v2XpLedger,
        distractions: world.v2DistractionEvents,
        parentDigest: world.v2ParentDigest,
        autonomyLevel: world.autonomyLevel,
        familyBusyWindows: world.familyBusyWindows,
        celebratedMilestoneIds: world.celebratedMilestoneIds,
      });
      if (world.autonomyLevel) setAutonomyLevelState(world.autonomyLevel);
      if (Array.isArray(world.familyBusyWindows)) setFamilyBusyWindowsState(world.familyBusyWindows);
      if (Array.isArray(world.celebratedMilestoneIds)) setCelebratedMilestoneIdsState(world.celebratedMilestoneIds);
      if (Array.isArray(world.focusRooms)) {
        setFocusRooms(world.focusRooms);
      }

      if (role === 'ogrenci') {
        setProfile((prev) =>
          prev
            ? {
                ...world.studentProfile,
                kvkkOnayTarihi: prev.kvkkOnayTarihi ?? world.studentProfile.kvkkOnayTarihi,
              }
            : world.studentProfile
        );
        setBlocks(world.studentBlocks);
        setSessions(world.studentSessions);
        setAcademicState(world.studentAcademicState);
        setGoalContract(world.goalContract);
        setPendingFocusApprovals(world.pendingFocusApprovals);
        setApprovalHistory(world.approvalHistory);
        setClassGroups(projectClassGroupsForRole(world, 'ogrenci', world.studentProfile.id));
        if (Array.isArray(world.coachLogs)) {
          setCoachLogs(world.coachLogs);
        }
        setXpTotal((prev) => getUserXpBalance(world.studentProfile.uid, prev));
      } else if (role === 'veli') {
        setBlocks(world.studentBlocks);
        setSessions(world.studentSessions);
        setGoalContract(world.goalContract);
        setLinkedStudents([projectStudentSummaryForParent(world)]);
        setPendingFocusApprovals(world.pendingFocusApprovals);
        setApprovalHistory(world.approvalHistory);
        setParentTeacherMessages(world.parentTeacherMessages);
      } else if (role === 'ogretmen') {
        setClassGroups(projectClassGroupsForRole(world, 'ogretmen', 1));
        setTeacherStats(projectTeacherPilotStats(world));
        setTeacherMicroInterventions(projectTeacherMicroInterventions(world));
        setParentTeacherMessages(world.parentTeacherMessages);
      }
    },
    [applyApprovalPrefLocally]
  );

  const pushDemoWorldToServer = useCallback(
    async (world: SharedDemoWorld, force = false): Promise<SharedDemoWorld | null> => {
      try {
        const res = await fetch('/api/demo-world', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-demo-world-id': getDemoWorldClientId(),
          },
          body: JSON.stringify({ world, force }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          world?: SharedDemoWorld | null;
          accepted?: boolean;
        };
        if (data.accepted === false && data.world && data.world.version === 1) {
          const synced = writeSharedDemoWorld(data.world);
          if (profile?.rol) {
            applySharedWorldToRoleState(synced, profile.rol);
          }
          return synced;
        }
        return world;
      } catch {
        return null;
      }
    },
    [applySharedWorldToRoleState, profile?.rol]
  );

  const mutateDemoWorld = useCallback(
    (updater: (prev: SharedDemoWorld) => SharedDemoWorld): SharedDemoWorld => {
      const current = readSharedDemoWorld();
      const next = writeSharedDemoWorld(updater(current));
      if (profile?.rol) {
        applySharedWorldToRoleState(next, profile.rol);
      }
      try {
        syncChannelRef.current?.postMessage({
          type: 'shared-world-updated',
          sourceRole: profile?.rol ?? null,
          updatedAt: next.updatedAt,
        });
      } catch {
        // BroadcastChannel kapalıysa yoksay
      }
      void pushDemoWorldToServer(next);
      return next;
    },
    [applySharedWorldToRoleState, profile?.rol, pushDemoWorldToServer]
  );
  mutateDemoWorldRef.current = mutateDemoWorld;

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
          if (authMode === 'demo') {
            const currentWorld = readSharedDemoWorld();
            const updatedWorld = writeSharedDemoWorld({
              ...currentWorld,
              studentAcademicState: next,
            });
            try {
              syncChannelRef.current?.postMessage({
                type: 'shared-world-updated',
                sourceRole: profile?.rol ?? null,
                updatedAt: updatedWorld.updatedAt,
              });
            } catch {
              // BroadcastChannel kapalıysa yoksay
            }
            void pushDemoWorldToServer(updatedWorld);
          } else if (authMode === 'supabase') {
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
      let hadLocalWorld = false;
      try {
        hadLocalWorld = Boolean(window.localStorage.getItem(SHARED_DEMO_WORLD_KEY));
      } catch {
        hadLocalWorld = false;
      }
      let world = readSharedDemoWorld();
      if (sinifDuzeyi && role === 'ogrenci' && world.studentProfile.sinifDuzeyi !== sinifDuzeyi) {
        world = writeSharedDemoWorld({
          ...world,
          studentProfile: {
            ...world.studentProfile,
            sinifDuzeyi,
          },
        });
      }

      let restoredStored: StoredDemoState | null = null;
      try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredDemoState;
          if (parsed?.profile?.rol === role && Array.isArray(parsed.blocks)) {
            restoredStored = parsed;
          }
        }
      } catch {
        // varsayılan demo
      }

      const roleProfile: UserProfile = {
        ...(role === 'ogrenci' ? world.studentProfile : initial.profile),
        ...(restoredStored?.profile?.rol === role && role !== 'ogrenci'
          ? {
              adSoyad: restoredStored.profile.adSoyad,
              odakSesiTercihi: restoredStored.profile.odakSesiTercihi,
            }
          : {}),
        kvkkOnayTarihi:
          (role === 'ogrenci' ? world.studentProfile.kvkkOnayTarihi : initial.profile.kvkkOnayTarihi) ??
          new Date().toISOString(),
      };

      skipNextDemoPersistRef.current = false;
      setProfile(roleProfile);
      setCoachLogs(
        role === 'ogrenci' && Array.isArray(world.coachLogs)
          ? world.coachLogs
          : Array.isArray(restoredStored?.coachLogs)
          ? restoredStored.coachLogs
          : initial.coachLogs
      );
      if (typeof world.requireParentFocusApproval === 'boolean') {
        applyApprovalPrefLocally(world.requireParentFocusApproval);
      }
      hydrateV2FromServer({
        rewards: world.v2FamilyRewards,
        cheers: world.v2ParentCheers,
        xpLedger: world.v2XpLedger,
        distractions: world.v2DistractionEvents,
        parentDigest: world.v2ParentDigest,
        autonomyLevel: world.autonomyLevel,
        familyBusyWindows: world.familyBusyWindows,
        celebratedMilestoneIds: world.celebratedMilestoneIds,
      });
      if (world.autonomyLevel) setAutonomyLevelState(world.autonomyLevel);
      if (Array.isArray(world.familyBusyWindows)) setFamilyBusyWindowsState(world.familyBusyWindows);
      if (Array.isArray(world.celebratedMilestoneIds)) setCelebratedMilestoneIdsState(world.celebratedMilestoneIds);
      const restoredByok = getClientByokCredentials();
      if (restoredByok) {
        const masked =
          restoredByok.apiKey.length <= 4
            ? '••••'
            : `••••${restoredByok.apiKey.slice(-4)}`;
        setDemoRawApiKey(restoredByok.apiKey);
        setApiConnections([
          {
            baglantiId: Date.now(),
            saglayici: restoredByok.provider,
            seciliModel:
              restoredByok.model || AI_PROVIDER_CATALOG[restoredByok.provider].defaultModel,
            maskeliAnahtar: masked,
            useServerKey: false,
            aktifMi: true,
          },
        ]);
      } else {
        setApiConnections([]);
        setDemoRawApiKey(null);
      }
      setAutoSeededServerGemini(false);
      setLastModelUsed(null);
      setHasLinkedParent(initial.hasLinkedParent);
      setParentInvite(initial.parentInvite);
      setApprovedParents(initial.approvedParents);
      setGuideMessages(initial.guideMessages);
      setFocusRooms(
        Array.isArray(world.focusRooms)
          ? world.focusRooms
          : Array.isArray(restoredStored?.focusRooms)
          ? restoredStored.focusRooms
          : initial.focusRooms
      );

      if (role === 'ogrenci') {
        setBlocks(world.studentBlocks);
        setSessions(world.studentSessions);
        setAcademicState(world.studentAcademicState);
        setGoalContract(world.goalContract);
        setLinkedStudents([]);
        setTeacherStats(null);
        setPendingFocusApprovals(world.pendingFocusApprovals);
        setApprovalHistory(world.approvalHistory);
        setClassGroups(projectClassGroupsForRole(world, 'ogrenci', world.studentProfile.id));
        setParentTeacherMessages([]);
      } else if (role === 'veli') {
        setBlocks(world.studentBlocks);
        setSessions(world.studentSessions);
        setLinkedStudents([projectStudentSummaryForParent(world)]);
        setTeacherStats(null);
        setPendingFocusApprovals(world.pendingFocusApprovals);
        setApprovalHistory(world.approvalHistory);
        setClassGroups([]);
        setGoalContract(world.goalContract);
        setParentTeacherMessages(world.parentTeacherMessages);
      } else {
        setBlocks(initial.blocks);
        setSessions(initial.sessions);
        setLinkedStudents([]);
        setTeacherStats(projectTeacherPilotStats(world));
        setTeacherMicroInterventions(projectTeacherMicroInterventions(world));
        setPendingFocusApprovals([]);
        setApprovalHistory([]);
        setClassGroups(projectClassGroupsForRole(world, 'ogretmen', 1));
        setGoalContract(null);
        setParentTeacherMessages(world.parentTeacherMessages);
      }

      writeStoredDemoSession({
        authMode: 'demo',
        role,
        sinifDuzeyi: roleProfile.sinifDuzeyi,
      });
      setAuthMode('demo');
      setXpTotal(getUserXpBalance(roleProfile.uid, 140));
      clearAllNotifications();

      // Sunucu üzerindeki oturuma özel demo durumunu kontrol et
      void fetch('/api/demo-world', {
        headers: {
          'x-demo-world-id': getDemoWorldClientId(),
        },
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { world?: SharedDemoWorld | null };
          const serverWorld = data.world;
          if (serverWorld && serverWorld.version === 1 && serverWorld.studentProfile) {
            const localMs = Date.parse(world.updatedAt || '0');
            const serverMs = Date.parse(serverWorld.updatedAt || '0');
            if (!hadLocalWorld || (Number.isFinite(serverMs) && serverMs > localMs)) {
              const synced = writeSharedDemoWorld(serverWorld);
              applySharedWorldToRoleState(synced, role);
              if (role === 'ogrenci') {
                setProfile((prev) =>
                  prev
                    ? {
                        ...synced.studentProfile,
                        kvkkOnayTarihi: prev.kvkkOnayTarihi,
                      }
                    : synced.studentProfile
                );
              }
            } else if (hadLocalWorld && Number.isFinite(localMs) && localMs > serverMs) {
              void pushDemoWorldToServer(world);
            }
          } else {
            void pushDemoWorldToServer(world);
          }
        })
        .catch(() => undefined);
    },
    [applyApprovalPrefLocally, applySharedWorldToRoleState, clearAllNotifications, pushDemoWorldToServer]
  );

  // Çoklu sekme ve roller arası anlık senkronizasyon (storage olayı)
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
            setParentTeacherMessages([]);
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

      if (event.key === SHARED_DEMO_WORLD_KEY && event.newValue && authMode === 'demo' && profile?.rol) {
        try {
          const prevPendingIds = new Set(pendingApprovalsRef.current.map((r) => r.istekId));
          const nextWorld = readSharedDemoWorld();
          skipNextDemoPersistRef.current = true;
          applySharedWorldToRoleState(nextWorld, profile.rol);
          if (profile.rol === 'veli') {
            const addedReq = nextWorld.pendingFocusApprovals.find(
              (r) => r.durum === 'bekliyor' && !prevPendingIds.has(r.istekId)
            );
            if (addedReq) {
              setStatusNotice(
                `${addedReq.ogrenciAdSoyad || 'Öğrenciniz'} (${addedReq.dersAdi || 'Odak'}) için oturum tamamlama onayı gönderdi!`
              );
            }
          } else if (profile.rol === 'ogrenci') {
            const newlyResolved = nextWorld.approvalHistory.find(
              (r) => prevPendingIds.has(r.istekId) && (r.durum === 'onaylandi' || r.durum === 'reddedildi')
            );
            if (newlyResolved) {
              setStatusNotice(
                newlyResolved.durum === 'onaylandi'
                  ? `Velin odak oturumunu onayladı!${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
                  : `Velin oturum bitirme isteğini reddetti.${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
              );
            }
          }
        } catch {
          // geçersiz depolama verisi
        }
        return;
      }

      if (event.key === DEMO_STORAGE_KEY && event.newValue && authMode === 'demo') {
        try {
          const parsed = JSON.parse(event.newValue) as StoredDemoState;
          if (parsed?.profile && Array.isArray(parsed.blocks)) {
            skipNextDemoPersistRef.current = true;
            if (Array.isArray(parsed.coachLogs)) setCoachLogs(parsed.coachLogs);
            if (Array.isArray(parsed.focusRooms)) setFocusRooms(parsed.focusRooms);
          }
        } catch {
          // geçersiz depolama verisi
        }
        return;
      }

      if (
        profile?.uid &&
        event.key === `${ACADEMIC_STORAGE_PREFIX}${profile.uid}` &&
        event.newValue &&
        authMode !== 'demo'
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
            restDayState:
              parsed.restDayState && typeof parsed.restDayState === 'object'
                ? parsed.restDayState
                : undefined,
            focusReflections: Array.isArray(parsed.focusReflections)
              ? parsed.focusReflections
              : [],
          });
        } catch {
          // yoksay
        }
      }
    };

    window.addEventListener('storage', handleStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('timecoach_demo_world_sync_v1');
        syncChannelRef.current = channel;
        channel.onmessage = (msgEvent) => {
          if (authMode !== 'demo' || !profile?.rol) return;
          const payload = msgEvent.data as { type?: string; sourceRole?: string | null } | null;
          if (payload?.type !== 'shared-world-updated' || payload.sourceRole === profile.rol) return;
          try {
            const prevPendingIds = new Set(pendingApprovalsRef.current.map((r) => r.istekId));
            const nextWorld = readSharedDemoWorld();
            skipNextDemoPersistRef.current = true;
            applySharedWorldToRoleState(nextWorld, profile.rol);
            if (profile.rol === 'veli') {
              const addedReq = nextWorld.pendingFocusApprovals.find(
                (r) => r.durum === 'bekliyor' && !prevPendingIds.has(r.istekId)
              );
              if (addedReq) {
                setStatusNotice(
                  `${addedReq.ogrenciAdSoyad || 'Öğrenciniz'} (${addedReq.dersAdi || 'Odak'}) için oturum tamamlama onayı gönderdi!`
                );
              }
            } else if (profile.rol === 'ogrenci') {
              const newlyResolved = nextWorld.approvalHistory.find(
                (r) => prevPendingIds.has(r.istekId) && (r.durum === 'onaylandi' || r.durum === 'reddedildi')
              );
              if (newlyResolved) {
                setStatusNotice(
                  newlyResolved.durum === 'onaylandi'
                    ? `Velin odak oturumunu onayladı!${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
                    : `Velin oturum bitirme isteğini reddetti.${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
                );
              }
            }
          } catch {
            // yoksay
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) {
        if (syncChannelRef.current === channel) {
          syncChannelRef.current = null;
        }
        channel.close();
      }
    };
  }, [applySharedWorldToRoleState, authMode, enterDemoMode, profile?.rol, profile?.uid, setStatusNotice]);

  // Demo modunda farklı cihazlar/tarayıcılar arasında 3 sn'de bir sunucu senkronizasyonu
  useEffect(() => {
    if (authMode !== 'demo' || !profile?.rol) return;
    const role = profile.rol;

    const timer = window.setInterval(async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const res = await fetch('/api/demo-world', {
          headers: {
            'x-demo-world-id': getDemoWorldClientId(),
          },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { world?: SharedDemoWorld | null };
        const serverWorld = data.world;
        if (!serverWorld || serverWorld.version !== 1) return;

        const localWorld = readSharedDemoWorld();
        const serverMs = Date.parse(serverWorld.updatedAt || '0');
        const localMs = Date.parse(localWorld.updatedAt || '0');
        if (!Number.isFinite(serverMs) || serverMs <= localMs) return;

        const prevPendingIds = new Set(pendingApprovalsRef.current.map((r) => r.istekId));
        const synced = writeSharedDemoWorld(serverWorld);
        skipNextDemoPersistRef.current = true;
        applySharedWorldToRoleState(synced, role);

        if (role === 'veli') {
          const addedReq = synced.pendingFocusApprovals.find(
            (r) => r.durum === 'bekliyor' && !prevPendingIds.has(r.istekId)
          );
          if (addedReq) {
            setStatusNotice(
              `${addedReq.ogrenciAdSoyad || 'Öğrenciniz'} (${addedReq.dersAdi || 'Odak'}) için oturum tamamlama onayı gönderdi!`
            );
          }
        } else if (role === 'ogrenci') {
          const newlyResolved = synced.approvalHistory.find(
            (r) =>
              prevPendingIds.has(r.istekId) &&
              (r.durum === 'onaylandi' || r.durum === 'reddedildi')
          );
          if (newlyResolved) {
            setStatusNotice(
              newlyResolved.durum === 'onaylandi'
                ? `Velin odak oturumunu onayladı!${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
                : `Velin oturum bitirme isteğini reddetti.${newlyResolved.veliNotu ? ` Not: ${newlyResolved.veliNotu}` : ''}`
            );
          }
        }
      } catch {
        // Çevrimdışıysa yerel depolamayla devam et
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [applySharedWorldToRoleState, authMode, profile?.rol, setStatusNotice]);

  // Supabase Auth dinleyicisi ve WebSocket gerçek zamanlı dinleyici
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const roleParam = params.get('role') as UserRole | null;
      const role: UserRole =
        roleParam === 'veli' || roleParam === 'ogretmen'
          ? roleParam
          : 'ogrenci';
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
              meta.rol === 'veli' || meta.rol === 'ogretmen'
                ? meta.rol
                : 'ogrenci',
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
        setV2StorageScope(syncedProfile.uid);
        const serverV2 = data.v2FamilyState as V2SyncedState | null | undefined;
        if (serverV2) {
          if (typeof serverV2.requireParentFocusApproval === 'boolean') {
            applyApprovalPrefLocally(serverV2.requireParentFocusApproval);
          }
          hydrateV2FromServer(serverV2);
          if (typeof serverV2.updatedAt === 'string') {
            lastV2UpdatedAtRef.current = serverV2.updatedAt;
          }
        }
        setXpTotal(getUserXpBalance(syncedProfile.uid, syncedProfile.xpTotal ?? 140));
        setBlocks(data.blocks ?? []);
        setSessions(data.sessions ?? []);
        setCoachLogs(data.coachLogs ?? []);
        const syncedConnections = (data.apiConnections ?? []) as ApiConnectionInfo[];
        setApiConnections(syncedConnections);
        const activeSynced = syncedConnections.find((c) => c.aktifMi);
        const currentByok = getClientByokCredentials();
        if (!activeSynced) {
          clearClientByokCredentials();
        } else if (currentByok && currentByok.provider !== activeSynced.saglayici) {
          clearClientByokCredentials();
        } else if (currentByok && currentByok.provider === activeSynced.saglayici) {
          setClientByokCredentials({
            provider: activeSynced.saglayici,
            apiKey: currentByok.apiKey,
            model: activeSynced.seciliModel || currentByok.model,
          });
        }
        setHasLinkedParent(Boolean(data.hasLinkedParent));
        setPendingFocusApprovals(data.pendingFocusApprovals ?? []);
        if (Array.isArray(data.approvalHistory)) {
          setApprovalHistory(data.approvalHistory);
        }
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
              serverAcademic.hedefNet != null ||
              Boolean(serverAcademic.restDayState) ||
              (serverAcademic.focusReflections?.length ?? 0) > 0)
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
                  restDayState:
                    parsed.restDayState && typeof parsed.restDayState === 'object'
                      ? parsed.restDayState
                      : undefined,
                  focusReflections: Array.isArray(parsed.focusReflections)
                    ? parsed.focusReflections
                    : [],
                  recurringFixedSlots: sanitizeRecurringFixedSlots(parsed.recurringFixedSlots),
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
          const [studentsRes, approvalsRes, msgsRes] = await Promise.all([
            fetch('/api/parent/students', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/parent/focus-approvals', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/messages/parent-teacher', { headers: { Authorization: `Bearer ${accessToken}` } }),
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
          if (msgsRes.ok) {
            const msgsData = await msgsRes.json();
            setParentTeacherMessages(msgsData.messages ?? []);
          }
        } else if (syncedProfile.rol === 'ogretmen') {
          const [statsRes, groupsRes, msgsRes, tplRes] = await Promise.all([
            fetch('/api/teacher/pilot-stats', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/groups', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/messages/parent-teacher', { headers: { Authorization: `Bearer ${accessToken}` } }),
            fetch('/api/teacher/templates', { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null),
          ]);
          if (statsRes.ok) {
            const statsData = await statsRes.json();
            setTeacherStats(statsData.stats ?? null);
          }
          if (groupsRes.ok) {
            const groupsData = await groupsRes.json();
            setClassGroups(groupsData.groups ?? []);
          }
          if (msgsRes.ok) {
            const msgsData = await msgsRes.json();
            setParentTeacherMessages(msgsData.messages ?? []);
          }
          if (tplRes && tplRes.ok) {
            const tplData = await tplRes.json();
            const cloudItems = Array.isArray(tplData.templates) ? (tplData.templates as TeacherTemplateItem[]) : [];
            const merged = mergeCloudTeacherTemplates(loadTeacherTemplates(), cloudItems);
            saveTeacherTemplates(merged);
            setTeacherTemplates(merged);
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
              const resolvedId = Number(payload.istekId);
              const decision = payload.decision as 'onaylandi' | 'reddedildi';
              const veliNotu = typeof payload.veliNotu === 'string' ? payload.veliNotu : null;
              const matchedPending = pendingApprovalsRef.current.find(
                (item) => item.istekId === resolvedId
              );
              setPendingFocusApprovals((prev) =>
                prev.filter((item) => item.istekId !== resolvedId)
              );
              const historyEntry: FocusApprovalRequest = {
                ...(matchedPending ?? {
                  istekId: resolvedId,
                  ogrenciUserId: Number(payload.ogrenciUserId ?? 0),
                  blockId: Number(payload.blockId ?? 0),
                  hedefSureDk: 50,
                  gerceklesenSure: 0,
                  gerceklesenSaniye: 0,
                  engellenenUygulamaSayisi: 0,
                  kesintiNedeni: null,
                  markCompleted: true,
                  createdAt: new Date().toISOString(),
                }),
                dersAdi:
                  typeof payload.dersAdi === 'string'
                    ? payload.dersAdi
                    : matchedPending?.dersAdi,
                durum: decision,
                veliNotu,
                yanitlanmaZamani:
                  typeof payload.yanitlanmaZamani === 'string'
                    ? payload.yanitlanmaZamani
                    : new Date().toISOString(),
              };
              setApprovalHistory((prev) => [
                historyEntry,
                ...prev.filter((h) => h.istekId !== resolvedId),
              ]);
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
                  veliNotu
                    ? `Velin henüz oturumu bitirmeyi onaylamadı: ${veliNotu}`
                    : 'Velin henüz oturumu bitirmeyi onaylamadı; odak oturumuna devam edebilirsin.'
                );
              }
            } else if (msg.type === 'focus:approval-expired') {
              const payload = msg.payload ?? {};
              const expiredId = Number(payload.istekId);
              setPendingFocusApprovals((prev) =>
                prev.filter((item) => item.istekId !== expiredId)
              );
              if (payload.expiredApproval) {
                const exp = payload.expiredApproval as FocusApprovalRequest;
                setApprovalHistory((prev) => [
                  exp,
                  ...prev.filter((h) => h.istekId !== exp.istekId),
                ]);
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
            } else if (msg.type === 'v2:updated') {
              const payload = msg.payload ?? {};
              const incomingState = payload.state as V2SyncedState | undefined;
              if (incomingState) {
                if (typeof incomingState.requireParentFocusApproval === 'boolean') {
                  applyApprovalPrefLocally(incomingState.requireParentFocusApproval);
                }
                hydrateV2FromServer(incomingState);
                if (typeof incomingState.updatedAt === 'string') {
                  lastV2UpdatedAtRef.current = incomingState.updatedAt;
                }
                if (profileRef.current?.uid) {
                  setXpTotal((prev) => getUserXpBalance(profileRef.current!.uid, prev));
                }
              }
            } else if (
              msg.type === 'class_sprint:updated' ||
              msg.type === 'room:presence_updated'
            ) {
              window.dispatchEvent(new CustomEvent('timecoach-ws-event', { detail: msg }));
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

    const onWsSend = (ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      try {
        wsRef.current.send(JSON.stringify(detail));
      } catch {
        // yoksay
      }
    };
    window.addEventListener('timecoach-ws-send', onWsSend);

    void client.auth.getSession().then(({ data }) => {
      void handleSession(data.session);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      void handleSession(session);
    });

    return () => {
      window.removeEventListener('timecoach-ws-send', onWsSend);
      subscription.unsubscribe();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [applyApprovalPrefLocally, enterDemoMode]);

  const hasPendingFocusApproval = pendingFocusApprovals.some((r) => r.durum === 'bekliyor');

  // Supabase modunda bekleyen veli onayı varsa WebSocket yedeği olarak 4 sn'de bir kontrol et
  useEffect(() => {
    if (authMode !== 'supabase' || profile?.rol !== 'ogrenci') return;
    if (!hasPendingFocusApproval) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await authFetch('/api/focus/approval-requests');
        const nextRequests = (res.requests ?? []) as FocusApprovalRequest[];
        const nextHistory = (res.history ?? []) as FocusApprovalRequest[];
        const hadPending = pendingApprovalsRef.current;
        const stillPendingIds = new Set(nextRequests.map((r) => r.istekId));
        const resolvedNow = hadPending.filter((r) => !stillPendingIds.has(r.istekId));

        setPendingFocusApprovals(nextRequests);
        if (nextHistory.length > 0) {
          setApprovalHistory(nextHistory);
        }
        if (resolvedNow.length > 0) {
          const meData = await authFetch('/api/me');
          if (Array.isArray(meData.blocks)) setBlocks(meData.blocks);
          if (Array.isArray(meData.sessions)) setSessions(meData.sessions);
        }
      } catch {
        // sessiz yoksay
      }
    }, 4000);

    return () => window.clearInterval(timer);
  }, [authFetch, authMode, hasPendingFocusApproval, profile?.rol]);

  // Yedek geri yüklendiğinde ekran verilerini otomatik yenile
  useEffect(() => {
    const onBackupImported = async () => {
      if (authMode === 'supabase') {
        try {
          const meData = await authFetch('/api/me');
          if (meData?.profile) setProfile(meData.profile as UserProfile);
          if (Array.isArray(meData?.blocks)) setBlocks(meData.blocks);
          if (Array.isArray(meData?.sessions)) setSessions(meData.sessions);
          if (Array.isArray(meData?.coachLogs)) setCoachLogs(meData.coachLogs);
          setStatusNotice('Yedek verileri geri yüklendi ve ekran otomatik güncellendi.');
        } catch {
          // yoksay
        }
      } else {
        setStatusNotice('Yedek araç verileri güncellendi.');
      }
    };
    window.addEventListener(BACKUP_IMPORTED_EVENT, onBackupImported);
    return () => window.removeEventListener(BACKUP_IMPORTED_EVENT, onBackupImported);
  }, [authFetch, authMode, setStatusNotice]);

  // Bağlantı geri geldiğinde çevrimdışı kuyruğa alınmış odak oturumlarını otomatik eşitle
  useEffect(() => {
    if (authMode !== 'supabase') return;
    const onOnline = () => {
      void (async () => {
        const queue = readOfflineQueue();
        let succeeded = 0;
        for (const item of queue) {
          if (item.kind !== 'complete_session' && item.kind !== 'focus_session_complete') {
            continue;
          }
          try {
            await authFetch('/api/sessions', {
              method: 'POST',
              headers: { 'X-Idempotency-Key': item.idempotencyKey },
              body: JSON.stringify(item.payload),
            });
            removeOfflineMutation(item.id);
            succeeded += 1;
          } catch {
            // Geçici bağlantı hatasıysa kuyrukta tut, sayaç artırma/silme
          }
        }
        if (succeeded > 0) {
          setStatusNotice(`Çevrimdışı bekleyen ${succeeded} odak oturumu eşitlendi.`);
          try {
            const meData = await authFetch('/api/me');
            if (Array.isArray(meData?.blocks)) setBlocks(meData.blocks);
            if (Array.isArray(meData?.sessions)) setSessions(meData.sessions);
          } catch {
            // yoksay
          }
        }
      })();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authFetch, authMode, setStatusNotice]);

  // Veli seçili öğrenciyi linkedStudents ile senkronize tut
  useEffect(() => {
    if (linkedStudents.length === 0) {
      if (selectedParentStudentId !== null) {
        setSelectedParentStudentId(null);
      }
      return;
    }
    if (!linkedStudents.some((s) => s.ogrenciUserId === selectedParentStudentId)) {
      setSelectedParentStudentId(linkedStudents[0].ogrenciUserId);
    }
  }, [linkedStudents, selectedParentStudentId]);

  // Supabase modunda veli seçili öğrenciyi değiştirdiğinde V2 aile durumunu hemen çek
  useEffect(() => {
    if (authMode !== 'supabase' || profile?.rol !== 'veli' || !selectedParentStudentId) return;
    lastV2UpdatedAtRef.current = '';
    void authFetch(`/api/v2/family-state?ogrenciUserId=${selectedParentStudentId}`)
      .then((res: { state?: V2SyncedState }) => {
        const st = res?.state;
        if (!st) return;
        if (st.updatedAt) {
          lastV2UpdatedAtRef.current = st.updatedAt;
        }
        if (typeof st.requireParentFocusApproval === 'boolean') {
          applyApprovalPrefLocally(st.requireParentFocusApproval);
        }
        hydrateV2FromServer(st);
      })
      .catch(() => undefined);
  }, [applyApprovalPrefLocally, authFetch, authMode, profile?.rol, selectedParentStudentId]);

  // Supabase modunda WebSocket bağlantısı kesilse dahi aile ödül/tebrik/onay ayarını cihazlar arası eşitle
  useEffect(() => {
    if (authMode !== 'supabase' || (profile?.rol !== 'ogrenci' && profile?.rol !== 'veli')) return;

    const syncFamilyV2 = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const activeParentStudentId =
          selectedParentStudentIdRef.current ?? linkedStudentsRef.current[0]?.ogrenciUserId;
        const studentParam =
          profile.rol === 'veli' && activeParentStudentId
            ? `?ogrenciUserId=${activeParentStudentId}`
            : '';
        const res = (await authFetch(`/api/v2/family-state${studentParam}`)) as {
          state?: V2SyncedState;
        };
        const st = res.state;
        if (!st) return;
        if (st.updatedAt && st.updatedAt === lastV2UpdatedAtRef.current) return;
        if (st.updatedAt) {
          lastV2UpdatedAtRef.current = st.updatedAt;
        }
        if (typeof st.requireParentFocusApproval === 'boolean') {
          applyApprovalPrefLocally(st.requireParentFocusApproval);
        }
        hydrateV2FromServer(st);
        if (profile.uid) {
          setXpTotal((prev) => getUserXpBalance(profile.uid, prev));
        }
      } catch {
        // yoksay
      }
    };

    const timer = window.setInterval(() => void syncFamilyV2(), 8000);
    return () => window.clearInterval(timer);
  }, [applyApprovalPrefLocally, authFetch, authMode, profile?.rol, profile?.uid]);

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
      if (password === '123456') {
        if (normalizedEmail === 'test@test.com') {
          enterDemoMode(context?.rol ?? 'ogrenci', context?.sinifDuzeyi);
          return;
        }
        if (normalizedEmail === 'ogrenci@test.com') {
          enterDemoMode('ogrenci', context?.sinifDuzeyi);
          return;
        }
        if (normalizedEmail === 'veli@test.com') {
          enterDemoMode('veli', context?.sinifDuzeyi);
          return;
        }
        if (normalizedEmail === 'ogretmen@test.com') {
          enterDemoMode('ogretmen', context?.sinifDuzeyi);
          return;
        }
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
    if (authMode === 'supabase') {
      clearV2LocalStorage();
      if (supabase) {
        await supabase.auth.signOut();
      }
    }
    setV2StorageScope(null);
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
    clearClientByokCredentials();
    setParentInvite(null);
    setApprovedParents([]);
    setHasLinkedParent(false);
    setLinkedStudents([]);
    setTeacherStats(null);
    setTeacherMicroInterventions([]);
    setGuideMessages([]);
    setPendingFocusApprovals([]);
    setApprovalHistory([]);
    setFocusRooms([]);
    setClassGroups([]);
    setGoalContract(null);
    setParentTeacherMessages([]);
    setAuthMode('unauthenticated');
  }, [authMode, clearAllNotifications]);

  const resetDemoData = useCallback(() => {
    const role = profile?.rol ?? 'ogrenci';
    clearSharedDemoWorld();
    const freshWorld = writeSharedDemoWorld(createInitialSharedDemoWorld());
    void pushDemoWorldToServer(freshWorld, true);
    const fresh = createInitialDemoSnapshot(role);
    setProfile({
      ...(role === 'ogrenci' ? freshWorld.studentProfile : fresh.profile),
      kvkkOnayTarihi: new Date().toISOString(),
    });
    setCoachLogs(fresh.coachLogs);
    setFocusRooms(fresh.focusRooms);
    setParentInvite(fresh.parentInvite);
    setApprovedParents(fresh.approvedParents);
    setHasLinkedParent(fresh.hasLinkedParent);
    setGuideMessages(fresh.guideMessages);
    applySharedWorldToRoleState(freshWorld, role);
    setAcademicState(freshWorld.studentAcademicState);
    if (role === 'ogrenci') {
      setLinkedStudents([]);
      setTeacherStats(null);
      setTeacherMicroInterventions([]);
      setParentTeacherMessages([]);
    } else if (role === 'veli') {
      setTeacherStats(null);
      setTeacherMicroInterventions([]);
      setClassGroups([]);
    } else {
      setLinkedStudents([]);
      setPendingFocusApprovals([]);
      setApprovalHistory([]);
      setGoalContract(null);
    }
    clearDemoParentInvites();
    clearV2LocalStorage();
    applyApprovalPrefLocally(freshWorld.requireParentFocusApproval !== false);
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
      window.localStorage.removeItem('timecoach_wellness_today_v1');
      window.localStorage.removeItem('timecoach_daily_wellness_v1');
      window.localStorage.removeItem('timecoach_daily_checkin_seen_date_v1');
      window.sessionStorage.removeItem('timecoach_wellness_dismissed_today');
      if (fresh.profile.uid && fresh.profile.rol === 'ogrenci') {
        window.localStorage.setItem(
          `${ACADEMIC_STORAGE_PREFIX}${fresh.profile.uid}`,
          JSON.stringify(freshWorld.studentAcademicState)
        );
      }
    } catch {
      // yoksay
    }
    setErrorMessage(null);
    setStatusNotice('Tüm demo verileri başlangıç durumuna sıfırlandı.');
  }, [applyApprovalPrefLocally, applySharedWorldToRoleState, profile?.rol, pushDemoWorldToServer, setErrorMessage, setStatusNotice]);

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
      try {
        window.localStorage.setItem(
          `timecoach_last_backup_at_v1_${profile.uid}`,
          new Date().toISOString()
        );
        window.dispatchEvent(new Event('timecoach-backup-exported'));
      } catch {
        // yoksay
      }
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
      } else {
        await fetch('/api/demo-world', { method: 'DELETE' }).catch(() => undefined);
      }
      clearStoredDemoSession();
      clearV2LocalStorage();
      applyApprovalPrefLocally(true);
      try {
        window.localStorage.removeItem(DEMO_STORAGE_KEY);
        window.localStorage.removeItem('timecoach_require_parent_focus_approval_v1');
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
      clearClientByokCredentials();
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
            if (next.rol === 'ogrenci') {
              mutateDemoWorld((w) => ({
                ...w,
                studentProfile: { ...w.studentProfile, ...updates },
              }));
            }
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
    [authFetch, authMode, mutateDemoWorld]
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
        const sanitizedSabitBloklar = sanitizeRecurringFixedSlots(updates.haftalikMusaitlik.sabitBloklar);
        const normalizedAvailability: WeeklyAvailability = {
          ...updates.haftalikMusaitlik,
          sabitBloklar: sanitizedSabitBloklar,
        };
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
              haftalikMusaitlik: normalizedAvailability,
            }),
          });
          const generated = await authFetch('/api/planner/generate', {
            method: 'POST',
            body: JSON.stringify({
              gunlukHedefDk: updates.gunlukHedefDk,
              oturumSuresiDk: updates.oturumSuresiDk,
              molaSuresiDk: updates.molaSuresiDk,
              haftalikMusaitlik: normalizedAvailability,
              smartBalance,
            }),
          });
          setProfile((prev) => (prev ? { ...prev, ...updates, haftalikMusaitlik: normalizedAvailability } : prev));
          persistAcademicState((prev) => ({
            ...prev,
            recurringFixedSlots: sanitizedSabitBloklar,
          }));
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
          availability: normalizedAvailability,
          gunlukHedefDk: updates.gunlukHedefDk,
          oturumSuresiDk: updates.oturumSuresiDk,
          molaSuresiDk: updates.molaSuresiDk,
          includePastDays: false,
          smartBoost,
          extraBusyWindows: familyBusyWindows,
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

        if (profile?.rol === 'ogrenci') {
          mutateDemoWorld((w) => ({
            ...w,
            studentProfile: {
              ...w.studentProfile,
              ...updates,
              haftalikMusaitlik: normalizedAvailability,
            },
            studentAcademicState: {
              ...w.studentAcademicState,
              recurringFixedSlots: sanitizedSabitBloklar,
            },
            studentBlocks: mergedBlocks,
          }));
          writeStoredDemoSession({
            authMode: 'demo',
            role: 'ogrenci',
            sinifDuzeyi: updates.sinifDuzeyi,
          });
        } else {
          setProfile((prev) => (prev ? { ...prev, ...updates, haftalikMusaitlik: normalizedAvailability } : prev));
          setBlocks(mergedBlocks);
        }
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
    [academicState, authFetch, authMode, blocks, mutateDemoWorld, profile?.id, profile?.rol]
  );

  // D3: Odak ses tercihini güncelle
  const updateFocusSound = useCallback(
    async (sound: FocusSoundType) => {
      if (authMode === 'demo' && profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentProfile: { ...w.studentProfile, odakSesiTercihi: sound },
        }));
      } else {
        setProfile((prev) => (prev ? { ...prev, odakSesiTercihi: sound } : prev));
      }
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
    [authFetch, authMode, mutateDemoWorld, profile?.rol]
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
        void syncStudyBlockToSupabase(draft);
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
      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentBlocks: [...w.studentBlocks, newBlock],
        }));
      } else {
        setBlocks((prev) => [...prev, newBlock]);
      }
      setStatusNotice(`${draft.dersAdi} bloğu programa eklendi.`);
      return newBlock;
    },
    [authFetch, authMode, mutateDemoWorld, profile?.id, profile?.rol]
  );

  const updateStudyBlock = useCallback(
    async (
      blockId: number,
      updates: {
        dersAdi?: string;
        konuNotu?: string;
        baslangicZamani?: string;
        sureDk?: number;
        molaDk?: number;
        durum?: StudyBlock['durum'];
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
      const applyUpdate = (list: StudyBlock[]) =>
        list.map((b) => {
          if (b.blockId !== blockId) return b;
          updatedBlock = {
            ...b,
            ...(updates.dersAdi !== undefined ? { dersAdi: updates.dersAdi.trim() } : {}),
            ...(updates.konuNotu !== undefined ? { konuNotu: updates.konuNotu.trim() } : {}),
            ...(updates.baslangicZamani !== undefined
              ? { baslangicZamani: updates.baslangicZamani }
              : {}),
            ...(updates.sureDk !== undefined ? { sureDk: updates.sureDk } : {}),
            ...(updates.molaDk !== undefined ? { molaDk: updates.molaDk } : {}),
            ...(updates.durum !== undefined ? { durum: updates.durum } : {}),
          };
          return updatedBlock;
        });

      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentBlocks: applyUpdate(w.studentBlocks),
        }));
      } else {
        setBlocks(applyUpdate);
      }
      setStatusNotice('Çalışma bloğu güncellendi.');
      return updatedBlock;
    },
    [authFetch, authMode, mutateDemoWorld, profile?.rol, setErrorMessage, setStatusNotice]
  );

  const removeStudyBlock = useCallback(
    async (blockId: number) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        await authFetch(`/api/blocks/${blockId}`, { method: 'DELETE' });
        setBlocks((prev) => prev.filter((b) => b.blockId !== blockId));
        return;
      }
      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentBlocks: w.studentBlocks.filter((b) => b.blockId !== blockId),
        }));
      } else {
        setBlocks((prev) => prev.filter((b) => b.blockId !== blockId));
      }
    },
    [authFetch, authMode, mutateDemoWorld, profile?.rol, setErrorMessage]
  );

  // A3: Oturum kaydetme (Veli bağlıyken kapatma/tamamlama talebi veli onayına gönderilir)
  const completeFocusSession = useCallback(
    async (payload: {
      blockId: number;
      dersAdi?: string | null;
      hedefSureDk: number;
      gerceklesenSure: number;
      gerceklesenSaniye: number;
      molaVerilenDk?: number;
      engellenenUygulamaSayisi: number;
      kesintiNedeni: string | null;
      completed: boolean;
      requireParentApproval?: boolean;
      timeoutApprovalIstekId?: number;
    }): Promise<{ status: 'saved' | 'awaiting_parent'; approvalRequest?: FocusApprovalRequest }> => {
      setErrorMessage(null);
      const shouldAskParent =
        payload.timeoutApprovalIstekId !== undefined
          ? false
          : payload.requireParentApproval ??
            (hasLinkedParent && requireParentFocusApproval && !payload.completed);
      const prevFocusedTotal = sessions.reduce(
        (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
        0
      );
      const weeklyTargetDk = goalContract?.haftalikOdakHedefDk ?? 0;

      const emitGoalNoticeIfCrossed = (baseMsg: string, addedMinutes: number) => {
        if (
          weeklyTargetDk > 0 &&
          prevFocusedTotal < weeklyTargetDk &&
          prevFocusedTotal + Math.max(0, addedMinutes) >= weeklyTargetDk
        ) {
          setStatusNotice(
            'Tebrikler! Haftalık sözleşme hedefine (%100) ulaştın; ödül onayı açıldı!'
          );
        } else {
          setStatusNotice(baseMsg);
        }
      };

      if (authMode === 'supabase') {
        if (shouldAskParent) {
          const res = await authFetch('/api/focus/approval-request', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setPendingFocusApprovals((prev) => [
            res.approvalRequest,
            ...prev.filter((p) => !(p.blockId === payload.blockId && p.durum === 'bekliyor')),
          ]);
          setStatusNotice(
            'Veli onayı anlık olarak gönderildi. Velin onayladığında oturum tamamlanacak (5 dk yanıt gelmezse doğrulama soruları açılır).'
          );
          return { status: 'awaiting_parent', approvalRequest: res.approvalRequest };
        }

        let res;
        try {
          res = await authFetch('/api/sessions', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
        } catch (err) {
          if (isLikelyNetworkFailure(err)) {
            const idempotencyKey = `focus_${payload.blockId}_${payload.gerceklesenSaniye}_${Date.now()}`;
            enqueueOfflineMutation({
              kind: 'focus_session_complete',
              idempotencyKey,
              payload: payload as unknown as Record<string, unknown>,
            });
            const nowOffline = new Date();
            const startedOffline = new Date(
              nowOffline.getTime() - payload.gerceklesenSaniye * 1000
            );
            const targetBlk = blocks.find((b) => b.blockId === payload.blockId);
            setSessions((prev) => [
              {
                sessionId: Date.now(),
                blockId: payload.blockId,
                userId: profile?.id ?? 1,
                dersAdi: payload.dersAdi ?? targetBlk?.dersAdi ?? null,
                hedefSureDk: payload.hedefSureDk,
                gerceklesenSure: payload.gerceklesenSure,
                gerceklesenSaniye: payload.gerceklesenSaniye,
                molaVerilenDk: Math.max(0, Math.round(payload.molaVerilenDk ?? 0)),
                engellenenUygulamaSayisi: payload.engellenenUygulamaSayisi,
                kesintiNedeni: payload.kesintiNedeni,
                veliOnayDurumu: 'onay_gerekmiyor',
                baslangicZamani: startedOffline.toISOString(),
                bitisZamani: nowOffline.toISOString(),
              },
              ...prev,
            ]);
            if (payload.completed) {
              setBlocks((prev) =>
                prev.map((b) =>
                  b.blockId === payload.blockId ? { ...b, durum: 'tamamlandi' } : b
                )
              );
            }
            setStatusNotice(
              'Bağlantı koptuğu için odak oturumu çevrimdışı kuyruğa alındı; internet geldiğinde otomatik eşitlenecek.'
            );
            return { status: 'saved' };
          }
          throw err;
        }
        if (res.requiresParentApproval) {
          setPendingFocusApprovals((prev) => [
            res.approvalRequest,
            ...prev.filter((p) => !(p.blockId === payload.blockId && p.durum === 'bekliyor')),
          ]);
          setStatusNotice(
            'Veli onayı istendi. Velin onaylayana kadar oturumun açık tutulacak.'
          );
          return { status: 'awaiting_parent', approvalRequest: res.approvalRequest };
        }
        if (res.expiredApproval) {
          const exp = res.expiredApproval as FocusApprovalRequest;
          setPendingFocusApprovals((prev) => prev.filter((p) => p.istekId !== exp.istekId));
          setApprovalHistory((prev) => [exp, ...prev.filter((h) => h.istekId !== exp.istekId)]);
        }
        setSessions((prev) => [res.session, ...prev]);
        setBlocks((prev) =>
          prev.map((b) => (b.blockId === payload.blockId ? res.block : b))
        );
        emitGoalNoticeIfCrossed(
          'Odak oturumu veritabanına kaydedildi.',
          payload.gerceklesenSure
        );
        return { status: 'saved' };
      }

      if (shouldAskParent) {
        const targetBlk = blocks.find((b) => b.blockId === payload.blockId);
        const req: FocusApprovalRequest = {
          istekId: Date.now(),
          ogrenciUserId: profile?.id ?? 1,
          ogrenciAdSoyad: profile?.adSoyad ?? 'Öğrenci',
          blockId: payload.blockId,
          dersAdi: payload.dersAdi ?? targetBlk?.dersAdi,
          hedefSureDk: payload.hedefSureDk,
          gerceklesenSure: payload.gerceklesenSure,
          gerceklesenSaniye: payload.gerceklesenSaniye,
          molaVerilenDk: Math.max(0, Math.round(payload.molaVerilenDk ?? 0)),
          engellenenUygulamaSayisi: payload.engellenenUygulamaSayisi,
          kesintiNedeni: payload.kesintiNedeni,
          markCompleted: payload.completed,
          durum: 'bekliyor',
          veliNotu: null,
          createdAt: new Date().toISOString(),
        };
        if (profile?.rol === 'ogrenci') {
          mutateDemoWorld((w) => ({
            ...w,
            pendingFocusApprovals: [
              req,
              ...w.pendingFocusApprovals.filter(
                (p) => !(p.blockId === payload.blockId && p.durum === 'bekliyor')
              ),
            ],
          }));
        } else {
          setPendingFocusApprovals((prev) => [
            req,
            ...prev.filter((p) => !(p.blockId === payload.blockId && p.durum === 'bekliyor')),
          ]);
        }
        setStatusNotice(
          'Velinize onay mesajı anlık olarak gönderildi. Onay gelince oturum tamamlanacak; 5 dk içinde yanıt gelmezse doğrulama sorularıyla bitirebilirsiniz.'
        );
        return { status: 'awaiting_parent', approvalRequest: req };
      }

      const targetBlk = blocks.find((b) => b.blockId === payload.blockId);
      const now = new Date();
      const startedAt = new Date(now.getTime() - payload.gerceklesenSaniye * 1000);
      const newSession: FocusSession = {
        sessionId: Date.now(),
        blockId: payload.blockId,
        userId: profile?.id ?? 1,
        dersAdi: payload.dersAdi ?? targetBlk?.dersAdi ?? null,
        hedefSureDk: payload.hedefSureDk,
        gerceklesenSure: payload.gerceklesenSure,
        gerceklesenSaniye: payload.gerceklesenSaniye,
        molaVerilenDk: Math.max(0, Math.round(payload.molaVerilenDk ?? 0)),
        engellenenUygulamaSayisi: payload.engellenenUygulamaSayisi,
        kesintiNedeni: payload.kesintiNedeni,
        veliOnayDurumu: 'onay_gerekmiyor',
        baslangicZamani: startedAt.toISOString(),
        bitisZamani: now.toISOString(),
      };
      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => {
          const expiredRes =
            payload.timeoutApprovalIstekId !== undefined
              ? expireTimedOutFocusApprovalAtomic({
                  pendingApprovals: w.pendingFocusApprovals,
                  approvalHistory: w.approvalHistory,
                  istekId: payload.timeoutApprovalIstekId,
                  now,
                })
              : null;
          return {
            ...w,
            pendingFocusApprovals: expiredRes
              ? expiredRes.nextPendingApprovals
              : w.pendingFocusApprovals,
            approvalHistory: expiredRes ? expiredRes.nextApprovalHistory : w.approvalHistory,
            studentSessions: [newSession, ...w.studentSessions],
            studentBlocks: payload.completed
              ? w.studentBlocks.map((b) =>
                  b.blockId === payload.blockId ? { ...b, durum: 'tamamlandi' } : b
                )
              : w.studentBlocks,
          };
        });
      } else {
        setSessions((prev) => [newSession, ...prev]);
        if (payload.completed) {
          setBlocks((prev) =>
            prev.map((b) =>
              b.blockId === payload.blockId ? { ...b, durum: 'tamamlandi' } : b
            )
          );
        }
      }
      emitGoalNoticeIfCrossed(
        'Odak oturumu istatistiklere kaydedildi.',
        payload.gerceklesenSure
      );
      return { status: 'saved' };
    },
    [
      authFetch,
      authMode,
      blocks,
      goalContract?.haftalikOdakHedefDk,
      hasLinkedParent,
      mutateDemoWorld,
      profile?.adSoyad,
      profile?.id,
      profile?.rol,
      requireParentFocusApproval,
      sessions,
      setErrorMessage,
      setStatusNotice,
    ]
  );

  // Özellik 1: Öğrenci AI Otopilot Telafi Planını Toplu Uygula
  const applyAutopilotPlan = useCallback(
    async (
      slots: Array<{
        dersAdi: string;
        konuNotu: string;
        baslangicZamani: string;
        sureDk: number;
        molaDk: number;
      }>
    ) => {
      if (slots.length === 0) return;
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const created: StudyBlock[] = [];
        for (const slot of slots) {
          const res = await authFetch('/api/blocks', {
            method: 'POST',
            body: JSON.stringify({
              dersAdi: slot.dersAdi,
              konuNotu: slot.konuNotu,
              baslangicZamani: slot.baslangicZamani,
              sureDk: slot.sureDk,
              molaDk: slot.molaDk,
              kaynak: 'ai_oneri',
            }),
          });
          if (res.block) created.push(res.block as StudyBlock);
        }
        setBlocks((prev) =>
          [...prev, ...created].sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani))
        );
        setStatusNotice(
          `AI Otopilot planı uygulandı; ${created.length} yüksek getirili telafi bloğu programa eklendi.`
        );
        return;
      }

      const seedNow = Date.now();
      const createdBlocks: StudyBlock[] = slots.map((slot, idx) => ({
        blockId: seedNow + idx + 1,
        userId: profile?.id ?? 1,
        dersAdi: slot.dersAdi,
        konuNotu: slot.konuNotu,
        baslangicZamani: slot.baslangicZamani,
        sureDk: slot.sureDk,
        molaDk: slot.molaDk,
        durum: 'bekliyor',
        kaynak: 'ai_oneri',
      }));
      mutateDemoWorld((w) => ({
        ...w,
        studentBlocks: [...w.studentBlocks, ...createdBlocks].sort((a, b) =>
          a.baslangicZamani.localeCompare(b.baslangicZamani)
        ),
      }));
      setStatusNotice(
        `AI Otopilot planı uygulandı; ${createdBlocks.length} yüksek getirili telafi bloğu programa eklendi.`
      );
    },
    [authFetch, authMode, mutateDemoWorld, profile?.id, setErrorMessage, setStatusNotice]
  );

  // A3: Demo veya canlı ortamda veli onayını atomik olarak yanıtla
  const resolveParentFocusApproval = useCallback(
    async (istekId: number, decision: 'onaylandi' | 'reddedildi', veliNotu?: string) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const prevStudents = linkedStudents;
        const res = await authFetch(`/api/parent/focus-approvals/${istekId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ decision, veliNotu }),
        });
        setPendingFocusApprovals(res.requests ?? []);
        if (Array.isArray(res.history)) setApprovalHistory(res.history);
        const nextStudents = (res.students ?? []) as ParentStudentSummary[];
        if (res.students) setLinkedStudents(nextStudents);
        const crossedGoal =
          decision === 'onaylandi' &&
          nextStudents.some((nextSt) => {
            const prevSt = prevStudents.find((p) => p.ogrenciUserId === nextSt.ogrenciUserId);
            const target = nextSt.haftalikHedefDk ?? 0;
            return checkGoalReachedTransition({
              prevMinutes: prevSt?.toplamOdakDakika ?? 0,
              nextMinutes: nextSt.toplamOdakDakika,
              weeklyTargetDk: target,
            });
          });
        setStatusNotice(
          crossedGoal
            ? 'Tebrikler! Öğrenciniz haftalık sözleşme hedefine (%100) ulaştı — ödül teslimini onaylayabilirsiniz.'
            : decision === 'onaylandi'
            ? 'Oturum kapatma isteği onaylandı, blok tamamlandı ve odak süresi istatistiklere işlendi.'
            : 'İstek reddedildi; öğrenci çalışmaya devam edebilir.'
        );
        return;
      }

      const worldBefore = readSharedDemoWorld();
      const atomic = applyFocusApprovalAtomic({
        pendingApprovals: worldBefore.pendingFocusApprovals,
        blocks: worldBefore.studentBlocks,
        sessions: worldBefore.studentSessions,
        linkedStudents,
        istekId,
        decision,
        veliNotu,
      });

      if (!atomic.found) return;

      const resolvedItem = atomic.resolvedRequest;
      const prevMinutes = worldBefore.studentSessions.reduce(
        (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
        0
      );
      const nextMinutes = atomic.nextSessions.reduce(
        (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
        0
      );
      const weeklyTargetDk = resolveEffectiveWeeklyGoal({
        gunlukHedefDk: worldBefore.studentProfile.gunlukHedefDk,
        goalContract: worldBefore.goalContract,
      });
      const crossedGoal =
        decision === 'onaylandi' &&
        checkGoalReachedTransition({
          prevMinutes,
          nextMinutes,
          weeklyTargetDk,
        });

      mutateDemoWorld((w) => ({
        ...w,
        pendingFocusApprovals: atomic.nextPendingApprovals,
        approvalHistory: resolvedItem
          ? [resolvedItem, ...w.approvalHistory.filter((r) => r.istekId !== istekId)]
          : w.approvalHistory,
        studentBlocks: atomic.nextBlocks,
        studentSessions: atomic.nextSessions,
      }));

      if (crossedGoal) {
        setStatusNotice(
          'Tebrikler! Öğrenciniz haftalık sözleşme hedefine (%100) ulaştı — ödül teslimini onaylayabilirsiniz!'
        );
      } else if (decision === 'onaylandi') {
        setStatusNotice(
          'Veli onayı verildi: blok tamamlandı olarak işaretlendi ve odak süresi istatistiklere eklendi.'
        );
      } else {
        setStatusNotice('Veli onayı reddedildi; öğrenci oturuma devam ediyor.');
      }
    },
    [authFetch, authMode, linkedStudents, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
          setClientByokCredentials({
            provider: saglayici,
            apiKey: rawApiKey.trim(),
            model: chosenModel,
          });
          setStatusNotice('AI sağlayıcı ve seçili model şifrelenerek kaydedildi.');
          return;
        }

        const clean = rawApiKey.trim();
        const masked = clean.length <= 4 ? '••••' : `••••${clean.slice(-4)}`;
        setDemoRawApiKey(clean);
        setClientByokCredentials({
          provider: saglayici,
          apiKey: clean,
          model: chosenModel,
        });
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
        const nextConns = (res.connections ?? []) as ApiConnectionInfo[];
        setApiConnections(nextConns);
        const activeConn = nextConns.find((c) => c.aktifMi);
        const creds = getClientByokCredentials();
        if (activeConn && creds && creds.provider === activeConn.saglayici) {
          setClientByokCredentials({ ...creds, model: seciliModel });
        }
        setStatusNotice(`Model "${seciliModel}" olarak güncellendi.`);
        return;
      }
      const nextList = apiConnections.map((c) =>
        c.baglantiId === baglantiId ? { ...c, seciliModel } : c
      );
      setApiConnections(nextList);
      const activeConn = nextList.find((c) => c.aktifMi);
      const creds = getClientByokCredentials();
      if (activeConn && creds && creds.provider === activeConn.saglayici) {
        setClientByokCredentials({ ...creds, model: seciliModel });
      }
      setStatusNotice(`Model "${seciliModel}" olarak güncellendi.`);
    },
    [apiConnections, authFetch, authMode]
  );

  const activateAiConnection = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      setLastModelUsed(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/ai-connections/${baglantiId}/activate`, {
          method: 'PATCH',
        });
        const nextConns = (res.connections ?? []) as ApiConnectionInfo[];
        setApiConnections(nextConns);
        const activeConn = nextConns.find((c) => c.aktifMi);
        const creds = getClientByokCredentials();
        if (!activeConn) {
          clearClientByokCredentials();
        } else if (creds && creds.provider !== activeConn.saglayici) {
          clearClientByokCredentials();
        } else if (creds && creds.provider === activeConn.saglayici) {
          setClientByokCredentials({
            ...creds,
            model: activeConn.seciliModel || creds.model,
          });
        }
        return;
      }
      const nextList = apiConnections.map((c) => ({
        ...c,
        aktifMi: c.baglantiId === baglantiId,
      }));
      setApiConnections(nextList);
      const activeConn = nextList.find((c) => c.aktifMi);
      const creds = getClientByokCredentials();
      if (!activeConn || (creds && creds.provider !== activeConn.saglayici)) {
        clearClientByokCredentials();
        setDemoRawApiKey(null);
      } else if (creds) {
        setClientByokCredentials({
          ...creds,
          model: activeConn.seciliModel || creds.model,
        });
      }
    },
    [apiConnections, authFetch, authMode]
  );

  const removeAiConnection = useCallback(
    async (baglantiId: number) => {
      setErrorMessage(null);
      setLastModelUsed(null);
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/ai-connections/${baglantiId}`, {
          method: 'DELETE',
        });
        const nextConns = (res.connections ?? []) as ApiConnectionInfo[];
        setApiConnections(nextConns);
        if (!nextConns.some((c) => c.aktifMi)) {
          clearClientByokCredentials();
        }
        return;
      }
      const nextList = apiConnections.filter((c) => c.baglantiId !== baglantiId);
      setApiConnections(nextList);
      if (!nextList.some((c) => c.aktifMi)) {
        setDemoRawApiKey(null);
        clearClientByokCredentials();
      }
    },
    [apiConnections, authFetch, authMode]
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
        if (profile?.rol === 'ogrenci') {
          mutateDemoWorld((w) => ({
            ...w,
            coachLogs: [newLog, ...(w.coachLogs ?? [])],
          }));
        } else {
          setCoachLogs((prev) => [newLog, ...prev]);
        }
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
    [activeAiConnection, analysis, authFetch, authMode, demoRawApiKey, mutateDemoWorld, profile]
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
        if (profile?.rol === 'ogrenci') {
          mutateDemoWorld((w) => ({
            ...w,
            coachLogs: (w.coachLogs ?? coachLogs).map((l) =>
              l.logId === logId ? { ...l, kullaniciTepkisi: feedback } : l
            ),
            studentBlocks: [createdBlock, ...w.studentBlocks],
          }));
        } else {
          setCoachLogs((prev) =>
            prev.map((l) => (l.logId === logId ? { ...l, kullaniciTepkisi: feedback } : l))
          );
          setBlocks((prev) => [createdBlock, ...prev]);
        }
        setStatusNotice(`${createdBlock.sureDk} dk ${createdBlock.dersAdi} telafi bloğu bugüne eklendi.`);
        return createdBlock;
      }

      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          coachLogs: (w.coachLogs ?? coachLogs).map((l) =>
            l.logId === logId ? { ...l, kullaniciTepkisi: feedback } : l
          ),
        }));
      } else {
        setCoachLogs((prev) =>
          prev.map((l) => (l.logId === logId ? { ...l, kullaniciTepkisi: feedback } : l))
        );
      }
      return null;
    },
    [
      analysis.recommendedDurationDk,
      analysis.recommendedSubject,
      authFetch,
      authMode,
      coachLogs,
      mutateDemoWorld,
      profile?.id,
      profile?.rol,
    ]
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
          const nextBlocks = [...mutation.updatedBlocks, ...createdBlocks];
          if (profile?.rol === 'ogrenci') {
            mutateDemoWorld((w) => ({
              ...w,
              studentBlocks: nextBlocks,
            }));
          } else {
            setBlocks(nextBlocks);
          }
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
    [
      activeAiConnection,
      authFetch,
      authMode,
      blocks,
      demoRawApiKey,
      mutateDemoWorld,
      profile?.id,
      profile?.rol,
    ]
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

  // Madde 10 + Özellik 4: Veli-Öğrenci Haftalık Hedef Sözleşmesi ve Ödül Ekonomisi
  const saveGoalContract = useCallback(
    async (input: {
      ogrenciUserId: number;
      haftalikOdakHedefDk?: number;
      haftalikBlokHedef?: number;
      ogrenciNotu?: string;
      veliNotu?: string;
      ogrenciOnayi?: boolean;
      veliOnayi?: boolean;
      odulHedefi?: string | null;
      odulTeslimEdildi?: boolean;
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
            prev.map((s) => {
              if (s.ogrenciUserId !== input.ogrenciUserId) return s;
              const nextWeeklyGoal = resolveEffectiveWeeklyGoal({
                gunlukHedefDk: s.gunlukHedefDk,
                goalContract: contract,
                fallbackWeeklyGoalDk: s.haftalikHedefDk,
              });
              const nextPct = Math.min(
                100,
                Math.max(0, Math.round((s.toplamOdakDakika / nextWeeklyGoal) * 100))
              );
              return {
                ...s,
                goalContract: contract,
                haftalikHedefDk: nextWeeklyGoal,
                haftalikHedefTamamlanmaYuzdesi: nextPct,
              };
            })
          );
        }
        setStatusNotice(
          input.odulTeslimEdildi
            ? 'Ödül teslimi onaylandı ve öğrenciye bildirildi.'
            : 'Haftalık hedef sözleşmesi kaydedildi.'
        );
        return contract;
      }

      const worldBefore = readSharedDemoWorld();
      const existing = worldBefore.goalContract;
      const nowIso = new Date().toISOString();

      const updated: ParentGoalContract = {
        sozlesmeId: existing?.sozlesmeId ?? Date.now(),
        ogrenciUserId: input.ogrenciUserId,
        veliUserId: existing?.veliUserId ?? (profile?.rol === 'veli' ? profile.id : null),
        haftalikOdakHedefDk:
          input.haftalikOdakHedefDk ?? existing?.haftalikOdakHedefDk ?? 1050,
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
        odulHedefi:
          input.odulHedefi !== undefined ? input.odulHedefi : existing?.odulHedefi ?? null,
        odulTeslimEdildi:
          input.odulTeslimEdildi !== undefined
            ? input.odulTeslimEdildi
            : existing?.odulTeslimEdildi ?? false,
        odulTeslimTarihi:
          input.odulTeslimEdildi === true
            ? existing?.odulTeslimTarihi || nowIso
            : input.odulTeslimEdildi === false
            ? null
            : existing?.odulTeslimTarihi ?? null,
        updatedAt: nowIso,
      };

      mutateDemoWorld((w) => ({
        ...w,
        goalContract: updated,
      }));

      setStatusNotice(
        input.odulTeslimEdildi
          ? 'Ödül teslimi onaylandı ve öğrenciye bildirildi.'
          : 'Haftalık hedef sözleşmesi kaydedildi.'
      );
      return updated;
    },
    [authFetch, authMode, mutateDemoWorld, profile?.id, profile?.rol, setErrorMessage, setStatusNotice]
  );

  // Özellik 1: Veli Önerilen Telafi Planını Onayla / Düzenle
  const approveParentRecoveryPlan = useCallback(
    async (input: {
      ogrenciUserId: number;
      dersAdi: string;
      konuNotu?: string;
      baslangicZamani: string;
      sureDk: number;
    }) => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        await authFetch('/api/parent/approve-recovery', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        const studentsRes = await authFetch('/api/parent/students');
        setLinkedStudents(studentsRes.students ?? []);
        setStatusNotice(
          `${input.dersAdi} telafi bloğu onaylandı ve öğrencinin programına eklendi.`
        );
        return;
      }

      mutateDemoWorld((w) => approveParentRecoveryInWorld(w, input).world);
      setStatusNotice(
        `${input.dersAdi} telafi bloğu onaylandı ve öğrencinin programına eklendi.`
      );
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
  );

  // Özellik 4: Veli Ödül Teslim Onayı
  const deliverContractReward = useCallback(
    async (ogrenciUserId: number) => {
      if (authMode === 'supabase') {
        await saveGoalContract({ ogrenciUserId, odulTeslimEdildi: true });
        return;
      }
      mutateDemoWorld((w) => deliverContractRewardInWorld(w));
      setStatusNotice('Haftalık ödül teslimi onaylandı ve öğrenci paneline yansıtıldı!');
    },
    [authMode, mutateDemoWorld, saveGoalContract, setStatusNotice]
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
    const nextInvites = saveDemoParentInvite(record);
    mutateDemoWorld((w) => ({
      ...w,
      demoParentInvites: nextInvites,
    }));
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
    mutateDemoWorld,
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
          const v2Res = (await authFetch('/api/v2/family-state').catch(() => null)) as
            | { state?: V2SyncedState }
            | null;
          if (v2Res?.state) {
            if (typeof v2Res.state.requireParentFocusApproval === 'boolean') {
              applyApprovalPrefLocally(v2Res.state.requireParentFocusApproval);
            }
            hydrateV2FromServer(v2Res.state);
          }
          setStatusNotice('Öğrenci hesabı başarıyla bağlandı.');
          return;
        }

        const world = readSharedDemoWorld();
        const combinedRecords = [...(world.demoParentInvites ?? []), ...loadDemoParentInvites()];
        const deduped = combinedRecords.filter(
          (rec, idx, arr) =>
            arr.findIndex(
              (x) => x.davetKodu === rec.davetKodu && x.createdAt === rec.createdAt
            ) === idx
        );
        const outcome = redeemDemoParentInviteRecord({
          records: deduped,
          code,
        });
        if (!outcome.ok) {
          throw new Error(outcome.error);
        }
        writeDemoParentInvites(outcome.updatedRecords);
        mutateDemoWorld((w) => ({
          ...w,
          demoParentInvites: outcome.updatedRecords,
        }));

        const templateStudent = projectStudentSummaryForParent(world);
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
    [applyApprovalPrefLocally, authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
      mutateDemoWorld((w) => ({
        ...w,
        focusRooms: [newRoom, ...(w.focusRooms ?? focusRooms)],
      }));
      setStatusNotice(`"${odaAdi}" odak odası kuruldu.`);
      return newRoom;
    },
    [authFetch, authMode, focusRooms, mutateDemoWorld, profile?.adSoyad, profile?.id]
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
      const applyModeration = (list: FocusRoomDetail[]) =>
        list.map((r) => {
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
        });
      mutateDemoWorld((w) => ({
        ...w,
        focusRooms: applyModeration(w.focusRooms ?? focusRooms),
      }));
      setStatusNotice('Oda moderasyon işlemi uygulandı.');
    },
    [authFetch, authMode, focusRooms, mutateDemoWorld]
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
      mutateDemoWorld((w) => ({
        ...w,
        focusRooms: (w.focusRooms ?? focusRooms).map((r) =>
          r.odaId === odaId ? { ...r, messages: [...r.messages, userMsg] } : r
        ),
      }));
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
        const aiMsg = {
          mesajId: Date.now() + 1,
          odaId,
          userId: null,
          gonderenTipi: 'ai' as const,
          gonderenAd: 'AI Katılımcı',
          icerik: aiText,
          createdAt: new Date().toISOString(),
        };
        mutateDemoWorld((w) => ({
          ...w,
          focusRooms: (w.focusRooms ?? focusRooms).map((r) =>
            r.odaId === odaId ? { ...r, messages: [...r.messages, aiMsg] } : r
          ),
        }));
      }
    },
    [
      activeAiConnection,
      askFocusCoachQuestion,
      authFetch,
      authMode,
      demoRawApiKey,
      focusRooms,
      mutateDemoWorld,
      profile?.adSoyad,
      profile?.id,
    ]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: [newGrp, ...w.classGroups],
      }));
      setStatusNotice(`"${grupAdi}" sınıf grubu oluşturuldu.`);
    },
    [authFetch, authMode, mutateDemoWorld, profile?.adSoyad, profile?.id]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) =>
          g.grupId === grupId ? { ...g, grupAdi: cleanName } : g
        ),
      }));
      setStatusNotice(`Sınıf adı "${cleanName}" olarak güncellendi.`);
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.filter((g) => g.grupId !== grupId),
      }));
      setStatusNotice('Sınıf grubu silindi.');
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) => {
          if (g.grupId !== grupId) return g;
          const nextMembers = (g.uyeler ?? []).filter((m) => m.userId !== ogrenciUserId);
          return {
            ...g,
            uyeler: nextMembers,
            uyeSayisi: g.uyeler ? nextMembers.length : Math.max(0, g.uyeSayisi - 1),
          };
        }),
      }));
      setStatusNotice('Öğrenci sınıf listesinden çıkarıldı.');
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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

  const fetchTeacherStudentDetail = useCallback(
    async (ogrenciUserId: number): Promise<TeacherStudentDetail | null> => {
      if (authMode === 'supabase') {
        const res = await authFetch(`/api/teacher/students/${ogrenciUserId}/detail`);
        return (res.detail as TeacherStudentDetail) ?? null;
      }
      return projectTeacherStudentDetail(readSharedDemoWorld(), ogrenciUserId);
    },
    [authFetch, authMode]
  );

  const assignTeacherStudyBlocks = useCallback(
    async (params: {
      grupId: number;
      targetStudentUserId?: number | null;
      dersAdi: string;
      konuNotu?: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk?: number;
    }): Promise<number> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/teacher/assign-blocks', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        const count = Number(res.assignedCount ?? 0);
        setStatusNotice(
          params.targetStudentUserId
            ? `${params.dersAdi} çalışma bloğu seçili öğrenciye atandı.`
            : `${params.dersAdi} çalışma bloğu ${count} sınıf öğrencisine atandı.`
        );
        return count;
      }

      let assignedCount = 0;
      mutateDemoWorld((w) => {
        const res = assignStudyBlocksInSharedWorld(w, params);
        assignedCount = res.assignedCount;
        return res.world;
      });
      if (assignedCount === 0) {
        throw new Error('Hedef sınıf veya öğrenci bulunamadı.');
      }
      setStatusNotice(
        params.targetStudentUserId
          ? `${params.dersAdi} çalışma bloğu öğrencinin haftalık programına eklendi.`
          : `${params.dersAdi} çalışma bloğu ${assignedCount} sınıf öğrencisinin programına atandı.`
      );
      return assignedCount;
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
  );

  const sendParentTeacherMessage = useCallback(
    async (params: {
      ogrenciUserId?: number | null;
      ogrenciAdSoyad?: string | null;
      baslik?: string | null;
      icerik: string;
    }) => {
      setErrorMessage(null);
      if (!params.icerik.trim()) {
        throw new Error('Mesaj metni boş olamaz.');
      }
      if (authMode === 'supabase') {
        const res = await authFetch('/api/messages/parent-teacher', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        if (res.message) {
          setParentTeacherMessages((prev) => [res.message as ParentTeacherMessage, ...prev]);
        }
        setStatusNotice('Mesaj iletildi.');
        return;
      }

      const senderRol = profile?.rol === 'ogretmen' ? 'ogretmen' : 'veli';
      mutateDemoWorld((w) => {
        const res = appendParentTeacherMessageInWorld(w, {
          gonderenRol: senderRol,
          gonderenAdSoyad:
            profile?.adSoyad ??
            (senderRol === 'ogretmen' ? 'Ahmet Kaya (Öğretmen)' : 'Selin Yılmaz (Veli)'),
          ogrenciUserId: params.ogrenciUserId ?? 1,
          ogrenciAdSoyad: params.ogrenciAdSoyad ?? w.studentProfile.adSoyad,
          baslik: params.baslik ?? null,
          icerik: params.icerik,
        });
        return res.world;
      });
      setStatusNotice(
        senderRol === 'veli' ? 'Mesaj öğretmene iletildi.' : 'Mesaj veli bildirim kutusuna gönderildi.'
      );
    },
    [authFetch, authMode, mutateDemoWorld, profile?.adSoyad, profile?.rol, setErrorMessage, setStatusNotice]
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
      const normalizedCode = davetKodu.trim().toUpperCase();
      let joinedGroupName: string | null = null;
      mutateDemoWorld((w) => {
        const target = w.classGroups.find((g) => g.davetKodu.toUpperCase() === normalizedCode);
        if (!target) return w;
        joinedGroupName = target.grupAdi;
        const alreadyMember = (target.uyeler ?? []).some(
          (m) => m.userId === w.studentProfile.id
        );
        if (alreadyMember) return w;
        return {
          ...w,
          classGroups: w.classGroups.map((g) => {
            if (g.grupId !== target.grupId) return g;
            const nextMembers = [
              ...(g.uyeler ?? []),
              {
                userId: w.studentProfile.id,
                adSoyad: w.studentProfile.adSoyad,
                joinedAt: new Date().toISOString(),
              },
            ];
            return {
              ...g,
              uyeler: nextMembers,
              uyeSayisi: nextMembers.length,
            };
          }),
        };
      });
      setStatusNotice(
        joinedGroupName
          ? `"${joinedGroupName}" sınıf grubuna katıldın.`
          : `Demo sınıf grubuna (${normalizedCode}) katıldın.`
      );
    },
    [authFetch, authMode, mutateDemoWorld]
  );

  const createAssignment = useCallback(
    async (params: {
      grupId: number;
      baslik: string;
      aciklama?: string;
      dosyaUrl?: string | null;
      dosyaAdi?: string | null;
      sonTarih?: string | null;
      structuredQuiz?: StructuredQuizPayload | null;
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) =>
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
                    structuredQuiz: params.structuredQuiz ?? null,
                    createdAt: new Date().toISOString(),
                    submissions: [],
                  },
                  ...g.assignments,
                ],
              }
            : g
        ),
      }));
      setStatusNotice('Ödev / test sınıfa atandı.');
    },
    [authFetch, authMode, mutateDemoWorld]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) => ({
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
        })),
      }));
      setStatusNotice('Ödev bilgileri güncellendi.');
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) => ({
          ...g,
          assignments: g.assignments.filter((a) => a.odevId !== odevId),
        })),
      }));
      setStatusNotice('Ödev silindi.');
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
  );

  const submitAssignment = useCallback(
    async (params: {
      odevId: number;
      cevapMetni?: string;
      cevapDosyaUrl?: string | null;
      cevapDosyaAdi?: string | null;
      quizAttempt?: InteractiveQuizAttempt | null;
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
      const studentId = profile?.id ?? 1;
      const submission: ClassAssignmentSubmission = {
        cevapId: Date.now(),
        odevId: params.odevId,
        ogrenciUserId: studentId,
        ogrenciAdSoyad: profile?.adSoyad ?? 'Deniz Yılmaz',
        cevapMetni: params.cevapMetni ?? null,
        cevapDosyaUrl: params.cevapDosyaUrl ?? null,
        cevapDosyaAdi: params.cevapDosyaAdi ?? null,
        notPuan: params.quizAttempt ? `${params.quizAttempt.scorePct}/100` : null,
        ogretmenGeriBildirimi: params.quizAttempt
          ? `Otomatik interaktif test değerlendirmesi (${params.quizAttempt.correctCount}/${params.quizAttempt.totalQuestions} doğru).`
          : null,
        quizAttempt: params.quizAttempt ?? null,
        createdAt: new Date().toISOString(),
      };
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) => ({
          ...g,
          assignments: g.assignments.map((a) => {
            if (a.odevId !== params.odevId) return a;
            const others = (a.submissions ?? []).filter((s) => s.ogrenciUserId !== studentId);
            return {
              ...a,
              mySubmission: submission,
              submissions: [submission, ...others],
            };
          }),
        })),
      }));
      setStatusNotice('Ödev yanıtın öğretmenine iletildi.');
    },
    [authFetch, authMode, mutateDemoWorld, profile?.adSoyad, profile?.id]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) => ({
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
        })),
      }));
      setStatusNotice('Not ve geri bildirim kaydedildi.');
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage, setStatusNotice]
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
      const applyTimerUpdate = (list: FocusRoomDetail[]) =>
        list.map((r) => {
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
        });
      mutateDemoWorld((w) => ({
        ...w,
        focusRooms: applyTimerUpdate(w.focusRooms ?? focusRooms),
      }));
    },
    [authFetch, authMode, focusRooms, mutateDemoWorld, profile?.adSoyad, setErrorMessage]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) =>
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
        ),
      }));
      setStatusNotice('Sınıf duyurusu sabitlendi.');
    },
    [authFetch, authMode, mutateDemoWorld, profile?.adSoyad, setErrorMessage, setStatusNotice]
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
      mutateDemoWorld((w) => ({
        ...w,
        classGroups: w.classGroups.map((g) =>
          g.grupId === grupId
            ? {
                ...g,
                announcements: (g.announcements ?? []).filter((a) => a.duyuruId !== duyuruId),
              }
            : g
        ),
      }));
    },
    [authFetch, authMode, mutateDemoWorld, setErrorMessage]
  );

  // Akademik Araç Seti aksiyonları (Deneme Sınavları, Yanlış Kutusu, Müfredat, Sınav Takvimi)
  const addTrialExam = useCallback(
    (input: {
      sinavAdi: string;
      sinavTipi: TrialExamType;
      tarih: string;
      rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
      isBranchExam?: boolean;
      branchSubject?: string | null;
      durationMin?: number | null;
      totalQuestions?: number | null;
      cozumSirasi?: string[];
    }) => {
      const record = buildTrialExamRecord({
        id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sinavAdi: input.sinavAdi,
        sinavTipi: input.sinavTipi,
        tarih: input.tarih,
        rows: input.rows,
        isBranchExam: input.isBranchExam,
        branchSubject: input.branchSubject,
        durationMin: input.durationMin,
        totalQuestions: input.totalQuestions,
        cozumSirasi: input.cozumSirasi,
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
      zorlukSeviyesi?: MistakeDifficulty;
      ipucu?: string | null;
      notMetni: string;
      gorselUrl?: string | null;
    }) => {
      const card = createMistakeCard({
        id: `mistake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...input,
      });
      const matchedTopic = matchCurriculumTopicForMistake(
        input.dersAdi,
        input.konu,
        profile?.sinifDuzeyi,
        profile?.hedefSinav
      );
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: [card, ...prev.mistakeCards],
        ...(matchedTopic
          ? {
              curriculumStatus: {
                ...prev.curriculumStatus,
                [matchedTopic.id]: 'tekrar_gerekli',
              },
            }
          : {}),
      }));
      setStatusNotice(
        matchedTopic
          ? `Yanlış soru kaydedildi (${card.nextReviewDate} tekrarı) ve "${matchedTopic.konu}" müfredat haritasında "Tekrar Gerekli" olarak işaretlendi.`
          : `Yanlış soru kaydedildi; ilk tekrar tarihi ${card.nextReviewDate} olarak ayarlandı.`
      );
      return card;
    },
    [persistAcademicState, profile?.hedefSinav, profile?.sinifDuzeyi, setStatusNotice]
  );

  // Özellik 2: Fotoğraftan Otomatik Yanlış Kutusu Çıkarımı
  const extractMistakeCardFromMedia = useCallback(
    async (params: {
      mediaMimeType?: string | null;
      mediaBase64?: string | null;
      hintText?: string;
      fileName?: string;
    }): Promise<MistakeExtractionResult> => {
      setErrorMessage(null);
      if (authMode === 'supabase') {
        const res = await authFetch('/api/coach/extract-mistake', {
          method: 'POST',
          body: JSON.stringify({
            mediaMimeType: params.mediaMimeType ?? undefined,
            mediaBase64: params.mediaBase64 ?? undefined,
            hintText: params.hintText,
            fileName: params.fileName,
          }),
        });
        return res.extraction as MistakeExtractionResult;
      }

      if (!activeAiConnection) {
        return buildHeuristicMistakeExtractionFromHint({
          hintText: params.hintText,
          fileName: params.fileName,
          sinifDuzeyi: profile?.sinifDuzeyi,
          hedefSinav: profile?.hedefSinav,
        });
      }

      const res = await fetch('/api/coach/extract-mistake-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activeAiConnection.saglayici,
          model: activeAiConnection.seciliModel,
          apiKey: demoRawApiKey ?? '',
          useServerKey: Boolean(activeAiConnection.useServerKey),
          mediaMimeType: params.mediaMimeType ?? undefined,
          mediaBase64: params.mediaBase64 ?? undefined,
          hintText: params.hintText,
          fileName: params.fileName,
          sinifDuzeyi: profile?.sinifDuzeyi,
          hedefSinav: profile?.hedefSinav,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        extraction?: MistakeExtractionResult;
        error?: string;
      };
      if (!res.ok || !json.extraction) {
        throw new Error(json.error || 'Soru fotoğrafı analiz edilemedi.');
      }
      return json.extraction;
    },
    [
      activeAiConnection,
      authFetch,
      authMode,
      demoRawApiKey,
      profile?.hedefSinav,
      profile?.sinifDuzeyi,
      setErrorMessage,
    ]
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

  const awardXp = useCallback(
    (deltaXp: number, reason: string) => {
      if (!profile?.uid) return 0;
      const next = awardUserXp(profile.uid, deltaXp);
      setXpTotal(next);
      if (authMode === 'supabase') {
        void awardXpToSupabaseProfile(deltaXp, reason);
      }
      return next;
    },
    [authMode, profile?.uid]
  );

  const reviewMistakeCardSM2 = useCallback(
    async (cardId: string, quality: 1 | 3 | 5, scheduleAutoBlock = true) => {
      const target = academicState.mistakeCards.find((c) => c.id === cardId);
      if (!target) return null;
      const { updatedCard, sm2 } = applySM2ToMistakeCard(
        target,
        quality,
        academicState.examEvents
      );
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: prev.mistakeCards.map((c) => (c.id === cardId ? updatedCard : c)),
      }));
      if (scheduleAutoBlock) {
        const draft = buildSM2ReviewStudyBlockDraft(updatedCard, sm2.nextReviewDate);
        await addStudyBlock(draft);
      }
      awardXp(quality === 5 ? 20 : quality === 3 ? 15 : 10, 'SM-2 tekrar kartı');
      setStatusNotice(
        sm2.compressedByExam
          ? `SM-2 güncellendi! Yaklaşan sınav (${sm2.daysToExam} gün) nedeniyle tekrar ${sm2.nextReviewDate} tarihine sıkıştırıldı ve 15 dk blok eklendi.`
          : `SM-2 güncellendi: Sonraki tekrar ${sm2.nextReviewDate} (${sm2.interval} gün sonra).`
      );
      return sm2;
    },
    [academicState.examEvents, academicState.mistakeCards, addStudyBlock, awardXp, persistAcademicState, setStatusNotice]
  );

  const updateMistakeCardFields = useCallback(
    (cardId: string, updates: Partial<AcademicToolkitState['mistakeCards'][number]>) => {
      persistAcademicState((prev) => ({
        ...prev,
        mistakeCards: prev.mistakeCards.map((c) => (c.id === cardId ? { ...c, ...updates } : c)),
      }));
    },
    [persistAcademicState]
  );

  const bulkAddStudyBlocks = useCallback(
    async (
      drafts: Array<{
        dersAdi: string;
        konuNotu: string;
        baslangicZamani: string;
        sureDk: number;
        molaDk?: number;
        isRescueBlock?: boolean;
        compressionRatio?: number;
        rescheduledFromId?: number | null;
      }>
    ) => {
      if (drafts.length === 0) return;
      const baseId = Date.now();
      const created: StudyBlock[] = [];
      if (authMode === 'supabase') {
        for (const d of drafts) {
          const blk = await addStudyBlock({
            dersAdi: d.dersAdi,
            konuNotu: d.konuNotu,
            baslangicZamani: d.baslangicZamani,
            sureDk: d.sureDk,
            molaDk: d.molaDk ?? 5,
          });
          created.push(blk);
        }
        return created;
      }
      const newBlocks: StudyBlock[] = drafts.map((d, idx) => ({
        blockId: baseId + idx + 1,
        userId: profile?.id ?? 1,
        dersAdi: d.dersAdi,
        konuNotu: d.konuNotu,
        baslangicZamani: d.baslangicZamani,
        sureDk: d.sureDk,
        molaDk: d.molaDk ?? 5,
        durum: 'bekliyor',
        kaynak: d.isRescueBlock ? 'ai_oneri' : 'kural_motoru',
        isRescueBlock: d.isRescueBlock,
        compressionRatio: d.compressionRatio,
        rescheduledFromId: d.rescheduledFromId ?? null,
      }));
      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentBlocks: [...w.studentBlocks, ...newBlocks],
        }));
      } else {
        setBlocks((prev) => [...prev, ...newBlocks]);
      }
      return newBlocks;
    },
    [addStudyBlock, authMode, mutateDemoWorld, profile?.id, profile?.rol]
  );

  const applyRescuedBlocks = useCallback(
    async (
      suggestions: Array<{
        originalBlockId: number;
        dersAdi: string;
        konuNotu: string;
        newStartIso: string;
        durationMin: number;
        compressionRatio: number;
      }>
    ) => {
      if (suggestions.length === 0) return;
      const rescuedOriginalIds = new Set(suggestions.map((s) => s.originalBlockId));
      if (authMode === 'supabase') {
        for (const s of suggestions) {
          await addStudyBlock({
            dersAdi: s.dersAdi,
            konuNotu: `[Kurtarma %${Math.round(s.compressionRatio * 100)}] ${s.konuNotu}`,
            baslangicZamani: s.newStartIso,
            sureDk: s.durationMin,
            molaDk: 5,
          });
          await updateStudyBlock(s.originalBlockId, { durum: 'kurtarildi' }).catch(() => undefined);
        }
        setStatusNotice(`${suggestions.length} blok suçluluk yaratmadan yeniden dengelendi.`);
        return;
      }

      const baseId = Date.now();
      const applyToList = (list: StudyBlock[]): StudyBlock[] => {
        const updated = list.map((b) =>
          rescuedOriginalIds.has(b.blockId) ? { ...b, durum: 'kurtarildi' as const } : b
        );
        const added: StudyBlock[] = suggestions.map((s, idx) => ({
          blockId: baseId + idx + 1,
          userId: profile?.id ?? 1,
          dersAdi: s.dersAdi,
          konuNotu: `[Kurtarma] ${s.konuNotu}`,
          baslangicZamani: s.newStartIso,
          sureDk: s.durationMin,
          molaDk: 5,
          durum: 'bekliyor',
          kaynak: 'ai_oneri',
          rescheduledFromId: s.originalBlockId,
          compressionRatio: s.compressionRatio,
          isRescueBlock: true,
        }));
        return [...updated, ...added];
      };

      if (profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          studentBlocks: applyToList(w.studentBlocks),
        }));
      } else {
        setBlocks(applyToList);
      }
      setStatusNotice(`${suggestions.length} blok %70 süreye sıkıştırılarak haftaya güvenle dağıtıldı.`);
    },
    [addStudyBlock, authMode, mutateDemoWorld, profile?.id, profile?.rol, setStatusNotice, updateStudyBlock]
  );

  // Öğrenci #1: Empatik Dinlenme Günü / Seri Dondurma
  const activateRestDayFreeze = useCallback(
    async (reason?: string) => {
      const result = activateRestDayFreezeInBlocks({
        blocks,
        restState: academicState.restDayState,
        busyWindows: familyBusyWindows,
        reason,
      });
      if (result.alreadyActive) {
        setStatusNotice('Bugün için empatik dinlenme günü zaten aktif; serin korunuyor.');
        return;
      }
      if (result.quotaExceeded) {
        setErrorMessage('Bu hafta dinlenme günü hakkını kullandın; gelecek hafta yeniden açılacak.');
        return;
      }

      persistAcademicState((prev) => ({
        ...prev,
        restDayState: result.nextRestState,
      }));

      if (result.shiftedBlocks.length > 0) {
        if (authMode === 'supabase') {
          for (const shifted of result.shiftedBlocks) {
            await updateStudyBlock(shifted.blockId, {
              baslangicZamani: shifted.baslangicZamani,
              durum: 'kurtarildi',
              konuNotu: shifted.konuNotu ?? undefined,
            }).catch(() => undefined);
          }
        } else if (profile?.rol === 'ogrenci') {
          const shiftedById = new Map(result.shiftedBlocks.map((s) => [s.blockId, s]));
          mutateDemoWorld((w) => ({
            ...w,
            studentBlocks: w.studentBlocks.map((b) => shiftedById.get(b.blockId) ?? b),
          }));
        } else {
          const shiftedById = new Map(result.shiftedBlocks.map((s) => [s.blockId, s]));
          setBlocks((prev) => prev.map((b) => shiftedById.get(b.blockId) ?? b));
        }
      }

      setStatusNotice(
        result.shiftedCount > 0
          ? `Dinlenme günü aktif: Serin donduruldu ve bugünkü ${result.shiftedCount} blok cezasız şekilde uygun günlere kaydırıldı.`
          : 'Dinlenme günü aktif: Bugün serin donduruldu, suçluluk hissetmeden toparlanabilirsin.'
      );
    },
    [
      academicState.restDayState,
      authMode,
      blocks,
      familyBusyWindows,
      mutateDemoWorld,
      persistAcademicState,
      profile?.rol,
      setErrorMessage,
      setStatusNotice,
      updateStudyBlock,
    ]
  );

  // Öğrenci #3: Odak Sonu 10 sn Öz-Değerlendirme
  const saveFocusReflection = useCallback(
    async (input: Omit<FocusSelfReflection, 'id' | 'createdAt'>) => {
      const entry: FocusSelfReflection = {
        ...input,
        id: `refl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      persistAcademicState((prev) => ({
        ...prev,
        focusReflections: [entry, ...(prev.focusReflections ?? [])].slice(0, 40),
      }));

      if (input.autoScheduledReview && (input.rating === 'tekrar' || input.rating === 'zorlandim')) {
        const slot = pickSlotAvoidingFamilyWindows({
          existingBlocks: blocks,
          busyWindows: familyBusyWindows,
          durationDk: 30,
          minDayOffset: 1,
          preferredHour: 17,
        });
        await addStudyBlock({
          dersAdi: input.dersAdi,
          konuNotu: `${input.konuNotu || input.dersAdi} · Öz-değerlendirme hızlı tekrarı`,
          baslangicZamani: slot.toISOString(),
          sureDk: 30,
          molaDk: 5,
        }).catch(() => undefined);
      }

      setStatusNotice(
        input.autoScheduledReview
          ? 'Öz-değerlendirme kaydedildi ve yarın için 30 dk kısa tekrar bloğu eklendi.'
          : 'Öz-değerlendirme kaydedildi.'
      );
    },
    [addStudyBlock, blocks, familyBusyWindows, persistAcademicState, setStatusNotice]
  );

  // Veli #5: Kademeli Özerklik / Güven Seviyesi Modu
  const setAutonomyLevelMode = useCallback(
    (nextLevel: ParentAutonomyLevel) => {
      const nextApproval = resolveApprovalFromAutonomyLevel(nextLevel);
      setAutonomyLevelState(nextLevel);
      saveStoredAutonomyLevel(nextLevel);
      applyApprovalPrefLocally(nextApproval);
      if (authMode === 'demo') {
        mutateDemoWorld((w) => ({
          ...w,
          autonomyLevel: nextLevel,
          requireParentFocusApproval: nextApproval,
        }));
      } else if (authMode === 'supabase' && (profile?.rol === 'veli' || profile?.rol === 'ogrenci')) {
        const targetStudentId =
          profile?.rol === 'veli'
            ? (selectedParentStudentId ?? linkedStudents[0]?.ogrenciUserId)
            : profile?.id;
        void authFetch('/api/v2/family-state', {
          method: 'PUT',
          body: JSON.stringify({
            ...(targetStudentId ? { ogrenciUserId: targetStudentId } : {}),
            state: {
              autonomyLevel: nextLevel,
              requireParentFocusApproval: nextApproval,
            },
          }),
        }).catch(() => undefined);
      }
      setStatusNotice('Güven ve özerklik seviyesi güncellendi.');
    },
    [
      applyApprovalPrefLocally,
      authFetch,
      authMode,
      linkedStudents,
      mutateDemoWorld,
      profile?.id,
      profile?.rol,
      selectedParentStudentId,
      setStatusNotice,
    ]
  );

  // Veli #6: Çakışma Önleyici Aile Takvimi Penceresi
  const updateFamilyBusyWindows = useCallback(
    (nextWindows: FamilyBusyWindow[]) => {
      const saved = saveFamilyBusyWindows(nextWindows);
      setFamilyBusyWindowsState(saved);
      if (authMode === 'demo') {
        mutateDemoWorld((w) => ({
          ...w,
          familyBusyWindows: saved,
        }));
      }
      setStatusNotice('Aile takvimi pencereleri güncellendi ve öğrenci programıyla eşlendi.');
    },
    [authMode, mutateDemoWorld, setStatusNotice]
  );

  // Veli #7: Kilometre Taşı Kutlamaları
  const celebrateFamilyMilestone = useCallback(
    (milestoneId: string, milestoneTitle: string, studentId: number, customMessage?: string) => {
      const nextIds = markMilestoneCelebrated(milestoneId);
      setCelebratedMilestoneIdsState(nextIds);
      sendParentCheer({
        parentId: profile?.id ?? 1,
        studentId,
        badgeType: 'gurur_duydum',
        message:
          customMessage ||
          `Kilometre Taşı Kutlaması (${milestoneTitle}): İstikrarlı emeğinle gurur duyuyorum!`,
      });
      if (authMode === 'demo') {
        mutateDemoWorld((w) => ({
          ...w,
          celebratedMilestoneIds: nextIds,
        }));
      }
      setStatusNotice(`"${milestoneTitle}" için kutlama mesajı öğrenciye iletildi!`);
    },
    [authMode, mutateDemoWorld, profile?.id, setStatusNotice]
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
        id: `exam-ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      persistAcademicState((prev) => ({
        ...prev,
        examEvents: [...prev.examEvents, nextEv],
      }));
      if (authMode === 'supabase') {
        void syncExamScheduleToSupabase(nextEv);
      }
      setStatusNotice(`"${nextEv.baslik}" sınav takvimine eklendi.`);
    },
    [authMode, persistAcademicState, setStatusNotice]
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
    (payload: LiveStateSyncPayload) => {
      if (authMode === 'demo' && profile?.rol === 'ogrenci') {
        mutateDemoWorld((w) => ({
          ...w,
          ...(payload.profile ? { studentProfile: payload.profile } : {}),
          ...(payload.blocks ? { studentBlocks: payload.blocks } : {}),
        }));
      } else {
        if (payload.profile) {
          setProfile(payload.profile);
        }
        if (authMode === 'supabase' && payload.sourceTransport === 'direct') {
          if (payload.blocks) {
            setBlocks(payload.blocks);
          }
          void (async () => {
            try {
              if (payload.profile) {
                await authFetch('/api/me', {
                  method: 'PUT',
                  body: JSON.stringify({
                    adSoyad: payload.profile.adSoyad,
                    sinifDuzeyi: payload.profile.sinifDuzeyi,
                    hedefSinav: payload.profile.hedefSinav,
                    gunlukHedefDk: payload.profile.gunlukHedefDk,
                    oturumSuresiDk: payload.profile.oturumSuresiDk,
                    molaSuresiDk: payload.profile.molaSuresiDk,
                    odakSesiTercihi: payload.profile.odakSesiTercihi,
                    haftalikMusaitlik: payload.profile.haftalikMusaitlik,
                  }),
                });
              }
              if (payload.replacedRulePlan) {
                const targetProfile = payload.profile ?? profileRef.current;
                if (targetProfile) {
                  await authFetch('/api/planner/generate', {
                    method: 'POST',
                    body: JSON.stringify({
                      gunlukHedefDk: targetProfile.gunlukHedefDk,
                      oturumSuresiDk: targetProfile.oturumSuresiDk,
                      molaSuresiDk: targetProfile.molaSuresiDk,
                      haftalikMusaitlik: targetProfile.haftalikMusaitlik,
                    }),
                  });
                }
              } else if (payload.opsMutation) {
                const { updatedBlocks, modifiedBlockIds, deletedBlockIds, createdDrafts } =
                  payload.opsMutation;
                for (const blockId of modifiedBlockIds) {
                  const modified = updatedBlocks.find((b) => b.blockId === blockId);
                  if (!modified) continue;
                  await authFetch(`/api/blocks/${blockId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      dersAdi: modified.dersAdi,
                      konuNotu: modified.konuNotu,
                      baslangicZamani: modified.baslangicZamani,
                      sureDk: modified.sureDk,
                      molaDk: modified.molaDk,
                    }),
                  }).catch(() => undefined);
                }
                for (const delId of deletedBlockIds) {
                  await authFetch(`/api/blocks/${delId}`, { method: 'DELETE' }).catch(() => undefined);
                }
                for (const draft of createdDrafts) {
                  await authFetch('/api/blocks', {
                    method: 'POST',
                    body: JSON.stringify({
                      dersAdi: draft.dersAdi,
                      konuNotu: draft.konuNotu ?? '',
                      baslangicZamani: draft.baslangicZamani,
                      sureDk: draft.sureDk,
                      molaDk: draft.molaDk,
                      kaynak: 'ai_oneri',
                    }),
                  }).catch(() => undefined);
                }
              } else {
                if (payload.deletedBlockIds && payload.deletedBlockIds.length > 0) {
                  for (const delId of payload.deletedBlockIds) {
                    await authFetch(`/api/blocks/${delId}`, { method: 'DELETE' }).catch(() => undefined);
                  }
                }
                if (payload.addedDraft) {
                  await authFetch('/api/blocks', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...payload.addedDraft,
                      konuNotu: payload.addedDraft.konuNotu ?? '',
                      kaynak: 'ai_oneri',
                    }),
                  }).catch(() => undefined);
                }
              }

              const refreshed = await authFetch('/api/me/sync', {
                method: 'POST',
                body: JSON.stringify({}),
              }).catch(() => null);
              if (refreshed && Array.isArray(refreshed.blocks)) {
                setBlocks(refreshed.blocks);
              }
            } catch {
              // canlı araç arka plan kalıcılığı hatasını sessiz geç
            }
          })();
        } else if (payload.blocks) {
          // bridge transport zaten sunucuda kalıcı kaydedip güncel blok listesini döndürür
          setBlocks(payload.blocks);
        }
      }
      if (payload.summary) {
        setStatusNotice(payload.summary);
      }
    },
    [authFetch, authMode, mutateDemoWorld, profile?.rol, setStatusNotice]
  );

  // Öğretmen #10: Bulut Şablon Senkronizasyonu + Zümre Paylaşımı
  const saveTeacherTemplateCloud = useCallback(
    async (input: Omit<TeacherTemplateItem, 'id' | 'createdAt'> & { id?: string }) => {
      const createdId = input.id || `tpl-${input.kind}-${Date.now()}`;
      const localList = addTeacherTemplate(input);
      const createdItem = localList[0] ?? {
        ...input,
        id: createdId,
        createdAt: new Date().toISOString(),
      };
      setTeacherTemplates(localList);

      if (authMode === 'supabase') {
        try {
          const res = await authFetch('/api/teacher/templates', {
            method: 'POST',
            body: JSON.stringify({
              ...createdItem,
              id: createdItem.id,
              authorName: profile?.adSoyad ?? undefined,
            }),
          });
          if (Array.isArray(res.templates)) {
            const merged = mergeCloudTeacherTemplates(localList, res.templates);
            saveTeacherTemplates(merged);
            setTeacherTemplates(merged);
            setStatusNotice('Şablon bulut kütüphanenize kaydedildi.');
            return merged;
          }
        } catch {
          // Yerel yedek korunur
        }
      }
      setStatusNotice('Şablon kütüphaneye kaydedildi.');
      return localList;
    },
    [authFetch, authMode, profile?.adSoyad, setStatusNotice]
  );

  const deleteTeacherTemplateCloud = useCallback(
    async (templateId: string) => {
      const localNext = deleteTeacherTemplate(templateId);
      setTeacherTemplates(localNext);
      if (authMode === 'supabase') {
        try {
          const res = await authFetch(`/api/teacher/templates/${encodeURIComponent(templateId)}`, {
            method: 'DELETE',
          });
          if (Array.isArray(res.templates)) {
            const merged = mergeCloudTeacherTemplates(localNext, res.templates);
            saveTeacherTemplates(merged);
            setTeacherTemplates(merged);
          }
        } catch {
          // Yerel silme korunur
        }
      }
    },
    [authFetch, authMode]
  );

  const shareTeacherTemplateCode = useCallback(
    async (template: TeacherTemplateItem): Promise<{ shareCode: string; templates: TeacherTemplateItem[] }> => {
      const localShare = shareLocalZumreTemplate(template, profile?.adSoyad ?? 'Zümre Öğretmeni');
      setTeacherTemplates(localShare.templates);

      if (authMode === 'supabase') {
        try {
          const res = await authFetch('/api/teacher/templates/share', {
            method: 'POST',
            body: JSON.stringify({ template }),
          });
          if (res.shareCode) {
            const cloudList = Array.isArray(res.templates)
              ? mergeCloudTeacherTemplates(localShare.templates, res.templates)
              : localShare.templates;
            saveTeacherTemplates(cloudList);
            setTeacherTemplates(cloudList);
            setStatusNotice(`Zümre paylaşım kodu üretildi: ${res.shareCode}`);
            return { shareCode: String(res.shareCode), templates: cloudList };
          }
        } catch {
          // Yerel zümre kodu ile devam
        }
      }
      setStatusNotice(`Zümre paylaşım kodu hazır: ${localShare.shareCode}`);
      return localShare;
    },
    [authFetch, authMode, profile?.adSoyad, setStatusNotice]
  );

  const importTeacherTemplateByCode = useCallback(
    async (
      code: string
    ): Promise<{ ok: true; imported: TeacherTemplateItem; templates: TeacherTemplateItem[] } | { ok: false; error: string }> => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) {
        return { ok: false, error: 'Lütfen geçerli bir zümre paylaşım kodu girin (örn. ZMR-TUREV3).' };
      }

      if (authMode === 'supabase') {
        try {
          const res = await authFetch('/api/teacher/templates/import', {
            method: 'POST',
            body: JSON.stringify({ shareCode: cleanCode }),
          });
          if (res.imported) {
            const cloudList = Array.isArray(res.templates)
              ? mergeCloudTeacherTemplates(loadTeacherTemplates(), res.templates)
              : [res.imported as TeacherTemplateItem, ...loadTeacherTemplates()];
            saveTeacherTemplates(cloudList);
            setTeacherTemplates(cloudList);
            setStatusNotice(`Zümre şablonu içe aktarıldı: ${res.imported.name}`);
            return { ok: true, imported: res.imported as TeacherTemplateItem, templates: cloudList };
          }
        } catch {
          // Yerel/yerleşik kodlarla dene
        }
      }

      const localRes = importLocalZumreTemplate(cleanCode);
      if (localRes.ok) {
        setTeacherTemplates(localRes.templates);
        setStatusNotice(`Zümre şablonu içe aktarıldı: ${localRes.imported.name}`);
      }
      return localRes;
    },
    [authFetch, authMode, setStatusNotice]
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
    selectedParentStudentId,
    setSelectedParentStudentId,
    teacherStats,
    teacherMicroInterventions,
    guideMessages,
    presetMessages,
    focusRooms,
    classGroups,
    academicState,
    goalContract,
    parentTeacherMessages,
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
    applyAutopilotPlan,
    completeFocusSession,
    resolveParentFocusApproval,
    approveParentRecoveryPlan,
    deliverContractReward,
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
        ? demoRawApiKey ||
          (getClientByokCredentials()?.provider === 'gemini'
            ? getClientByokCredentials()!.apiKey
            : null)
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
    fetchTeacherStudentDetail,
    assignTeacherStudyBlocks,
    sendParentTeacherMessage,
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
    extractMistakeCardFromMedia,
    advanceMistakeCard,
    deleteMistakeCard,
    scheduleMistakeReviewBlock,
    updateCurriculumTopicStatus,
    addExamEvent,
    deleteExamEvent,
    xpTotal,
    awardXp,
    requireParentFocusApproval,
    setRequireParentFocusApproval,
    autonomyLevel,
    setAutonomyLevelMode,
    familyBusyWindows,
    updateFamilyBusyWindows,
    celebratedMilestoneIds,
    celebrateFamilyMilestone,
    activateRestDayFreeze,
    saveFocusReflection,
    reviewMistakeCardSM2,
    updateMistakeCardFields,
    bulkAddStudyBlocks,
    teacherTemplates,
    saveTeacherTemplateCloud,
    deleteTeacherTemplateCloud,
    shareTeacherTemplateCode,
    importTeacherTemplateByCode,
    applyRescuedBlocks,
    defaultAvailability: DEFAULT_AVAILABILITY,
  };
}
