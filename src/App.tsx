// src/App.tsx
// TimeCoach AI ana uygulama kabuğu: URL tabanlı SPA yönlendirme (/giris, /program, /odak, /ai-koc, /odalar, /profil, 404),
// Rol bazlı yetkilendirme, AI Koç, Web Odak Modu, Sosyal Odak Odaları ve Sınıf Grupları.

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Compass } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { BrandLogo } from './components/BrandLogo';
import {
  GlassActionButton,
  GlassInteractiveButton,
  GlassPanelTransition,
  GlassSegmentedControl,
} from './components/GlassMotionControls';
import { SidebarShell } from './components/SidebarShell';
import { WeeklyPlannerView } from './components/WeeklyPlannerView';
import { ApiSetupWizardModal } from './components/ApiSetupWizardModal';
import type { ParentDashboardSection } from './components/ParentDashboardView';
import type { TeacherDashboardSection } from './components/TeacherDashboardView';

const StudentExamsPage = lazy(() =>
  import('./components/StudentAcademicPages').then((m) => ({ default: m.StudentExamsPage }))
);
const StudentReviewPage = lazy(() =>
  import('./components/StudentAcademicPages').then((m) => ({ default: m.StudentReviewPage }))
);
const FocusModeView = lazy(() =>
  import('./components/FocusModeView').then((m) => ({ default: m.FocusModeView }))
);
const AiCoachPanel = lazy(() =>
  import('./components/AiCoachPanel').then((m) => ({ default: m.AiCoachPanel }))
);
const ProfileSetupView = lazy(() =>
  import('./components/ProfileSetupView').then((m) => ({ default: m.ProfileSetupView }))
);
const ParentDashboardView = lazy(() =>
  import('./components/ParentDashboardView').then((m) => ({ default: m.ParentDashboardView }))
);
const TeacherDashboardView = lazy(() =>
  import('./components/TeacherDashboardView').then((m) => ({ default: m.TeacherDashboardView }))
);
const FocusRoomsView = lazy(() =>
  import('./components/FocusRoomsView').then((m) => ({ default: m.FocusRoomsView }))
);
const ClassGroupsView = lazy(() =>
  import('./components/ClassGroupsView').then((m) => ({ default: m.ClassGroupsView }))
);
const SmartOnboardingWizardModal = lazy(() =>
  import('./components/SmartOnboardingWizardModal').then((m) => ({
    default: m.SmartOnboardingWizardModal,
  }))
);
import { ThemeA11yControls } from './components/ThemeA11yControls';
import { NotificationCenterBell } from './components/NotificationCenterBell';
import {
  CommandPaletteModal,
  type CommandPaletteAction,
} from './components/CommandPaletteModal';
import {
  CustomTagAndGlobalSearchBar,
  StudentClassPulseCard,
} from './components/StudentPack11Tools';
import { StudentClassSprintCard } from './components/RoleWowTools';
import { CollapsibleToolCard } from './components/CollapsibleToolCard';
import { WeeklyDigestNewsletterCard } from './components/SharedPack11Tools';
import { readPowerJson } from './utils/powerSuite';
import { savePowerSuiteScope } from './utils/powerSuiteSync';
import {
  DEFAULT_CUSTOM_TAG_STORE,
  normalizeCustomTagStore,
} from './utils/featurePack11';
import { useTimeCoach } from './hooks/useTimeCoach';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStudyReminders } from './hooks/useStudyReminders';
import { ThemeA11yProvider, useThemeA11y } from './hooks/useThemeA11y';
import { NotificationProvider } from './hooks/useNotifications';
import { focusSoundEngine } from './utils/focusAudio';
import { isMistakeReviewDue } from './utils/academicFeatures';
import { pickNextOpenStudySlot } from './utils/coachingInsights';
import { pickSlotAvoidingFamilyWindows } from './utils/roleEnhancements';
import {
  buildUnifiedNotifications,
  loadReadNotificationIds,
  saveReadNotificationIds,
  type UnifiedNotificationItem,
} from './utils/notifications';
import {
  getDefaultScreenForRole,
  getRouteForScreen,
  normalizePathname,
  parseAppRoute,
  resolveScreenForPathAndRole,
  type AppScreen,
} from './utils/navigation';
import { readStoredDemoSession } from './utils/phase3Features';
import {
  buildJointGoalProposalPatch,
  formatTeacherGoalProposalMessageBody,
} from './utils/jointGoalReport';
import { canAccessCapability } from './utils/security';
import { shouldAutoPromptOnboarding } from './utils/onboardingWizard';
import type { StudyBlock } from './types/timecoach';

export default function App() {
  return (
    <ThemeA11yProvider>
      <NotificationProvider>
        <AppContent />
      </NotificationProvider>
    </ThemeA11yProvider>
  );
}

function AppContent() {
  const { isDark, reduceMotion, uiDensity, uiDensityChangeSeq } = useThemeA11y();
  const {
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
    parentTeacherMessages,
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
    respondToCoachLog,
    sendGuideCommand,
    applyLiveCoachSync,
    askFocusCoachQuestion,
    generateMiniQuiz,
    analyzeAssignmentWithAi,
    saveGoalContract,
    accessToken,
    demoGeminiApiKey,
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
    defaultAvailability,
  } = useTimeCoach();

  const { canInstall, isInstalled, isIOS, isOnline, promptInstall } = usePWAInstall();
  const {
    isSupported: remindersSupported,
    permission: reminderPermission,
    remindersEnabled,
    dueSummary: remindersDueSummary,
    toggleReminders,
    sendSampleNudgeNow,
  } = useStudyReminders({
    blocks,
    mistakeCards: academicState.mistakeCards,
    examEvents: academicState.examEvents,
    enabledForRole: profile?.rol === 'ogrenci',
  });

  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const parsedRoute = useMemo(() => parseAppRoute(routePath), [routePath]);

  const [currentScreen, setCurrentScreen] = useState<AppScreen>('planner');
  const [reviewInitialTab, setReviewInitialTab] = useState<
    'mistakes' | 'curriculum' | 'flashcards' | 'books' | 'notes'
  >('mistakes');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [communitySection, setCommunitySection] = useState<'rooms' | 'classes'>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.sessionStorage.getItem('timecoach_community_section_v1') === 'classes'
          ? 'classes'
          : 'rooms';
      } catch {
        return 'rooms';
      }
    }
    return 'rooms';
  });
  const [activeFocusBlock, setActiveFocusBlock] = useState<StudyBlock | null>(null);
  const [teacherMessageDraft, setTeacherMessageDraft] = useState<{
    studentId: number;
    title: string;
    body: string;
  } | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => new Set());
  const [isFocusRunning, setIsFocusRunning] = useState(false);
  const [showSmartOnboarding, setShowSmartOnboarding] = useState(false);
  const hasAutoPromptedOnboardingRef = useRef(false);

  useEffect(() => {
    if (hasAutoPromptedOnboardingRef.current || !profile) return;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    if (
      shouldAutoPromptOnboarding({
        authMode,
        role: profile.rol,
        uid: profile.uid,
        blocksCount: blocks.length,
        search,
      })
    ) {
      hasAutoPromptedOnboardingRef.current = true;
      setShowSmartOnboarding(true);
    }
  }, [authMode, blocks.length, profile]);

  const lastSyncedDensitySeqRef = useRef(0);
  useEffect(() => {
    if (!profile?.uid) return;
    if (uiDensityChangeSeq > lastSyncedDensitySeqRef.current) {
      lastSyncedDensitySeqRef.current = uiDensityChangeSeq;
      void savePowerSuiteScope(
        'ui_density',
        `timecoach_ui_density_v1_${profile.uid}`,
        uiDensity
      );
    }
  }, [profile?.uid, uiDensity, uiDensityChangeSeq]);

  const handleSetCommunitySection = useCallback((section: 'rooms' | 'classes') => {
    setCommunitySection(section);
    try {
      window.sessionStorage.setItem('timecoach_community_section_v1', section);
    } catch {
      // yoksay
    }
  }, []);

  const navigateToPath = useCallback(
    (targetPath: string, replace = false) => {
      if (typeof window === 'undefined') return;
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (normalizePathname(window.location.pathname) !== normalizePathname(targetPath)) {
        if (replace) {
          window.history.replaceState(null, '', targetPath);
        } else {
          window.history.pushState(null, '', targetPath);
        }
      } else if (replace && currentFull !== targetPath && !window.location.search.includes('autostart=')) {
        window.history.replaceState(null, '', targetPath);
      }
      setRoutePath(targetPath);
    },
    []
  );

  const navigateToScreen = useCallback(
    (
      screen: AppScreen,
      options?: {
        replace?: boolean;
        reviewTab?: 'mistakes' | 'curriculum' | 'flashcards' | 'books' | 'notes';
        communitySection?: 'rooms' | 'classes';
      }
    ) => {
      clearAllNotifications();
      if (screen === 'review') {
        setReviewInitialTab(options?.reviewTab ?? 'mistakes');
      }
      if (screen === 'community' && options?.communitySection) {
        handleSetCommunitySection(options.communitySection);
      }
      setCurrentScreen(screen);
      navigateToPath(getRouteForScreen(screen), Boolean(options?.replace));
    },
    [clearAllNotifications, handleSetCommunitySection, navigateToPath]
  );

  const notifStorageKey = profile ? `${profile.rol}_${profile.id}` : '';
  useEffect(() => {
    if (!notifStorageKey) {
      setReadNotifIds(new Set());
      return;
    }
    const store = typeof window !== 'undefined' ? window.localStorage : null;
    setReadNotifIds(loadReadNotificationIds(store, notifStorageKey));
  }, [notifStorageKey]);

  const unifiedNotifications = useMemo(() => {
    if (!profile) return [];
    return buildUnifiedNotifications({
      role: profile.rol,
      userId: profile.id,
      blocks,
      classGroups,
      linkedStudents,
      parentTeacherMessages,
      pendingFocusApprovals,
      approvalHistory,
      readIds: readNotifIds,
    });
  }, [
    approvalHistory,
    blocks,
    classGroups,
    linkedStudents,
    parentTeacherMessages,
    pendingFocusApprovals,
    profile,
    readNotifIds,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const commandPaletteActions = useMemo<CommandPaletteAction[]>(() => {
    if (!profile) return [];
    const list: CommandPaletteAction[] = [];

    if (profile.rol === 'ogrenci') {
      list.push(
        { id: 'go-planner', label: 'Haftalık Programım', category: 'Gezinme', keywords: 'takvim blok plan', onRun: () => navigateToScreen('planner') },
        { id: 'go-exams', label: 'Deneme & Net / Optik Form', category: 'Gezinme', keywords: 'sınav net optik', onRun: () => navigateToScreen('exams') },
        { id: 'go-mistakes', label: 'Yanlış Kutusu', category: 'Tekrar', keywords: 'hata tekrar', onRun: () => navigateToScreen('review', { reviewTab: 'mistakes' }) },
        { id: 'go-curriculum', label: 'Müfredat Haritası', category: 'Tekrar', keywords: 'konu müfredat', onRun: () => navigateToScreen('review', { reviewTab: 'curriculum' }) },
        { id: 'go-flashcards', label: 'Flashcard Konu Kartları (Sesli)', category: 'Aktif Hatırlama', keywords: 'kart sesli sm2', onRun: () => navigateToScreen('review', { reviewTab: 'flashcards' }) },
        { id: 'go-books', label: 'Kaynak & Soru Bankası Takibi', category: 'Kaynaklar', keywords: 'kitap test', onRun: () => navigateToScreen('review', { reviewTab: 'books' }) },
        { id: 'go-notes', label: 'Formül Kağıdı & Notlar', category: 'Notlar', keywords: 'özet pdf yazdır', onRun: () => navigateToScreen('review', { reviewTab: 'notes' }) },
        { id: 'go-focus', label: 'Odak Modu', category: 'Gezinme', keywords: 'sayaç pomodoro', onRun: () => navigateToScreen('focus') },
        { id: 'go-coach', label: 'AI Koç', category: 'Gezinme', keywords: 'sohbet sesli koç', onRun: () => navigateToScreen('coach') },
        { id: 'go-community', label: 'Odalar & Sınıflarım', category: 'Gezinme', keywords: 'oda sınıf ödev', onRun: () => navigateToScreen('community') },
        { id: 'go-profile', label: 'Profilim & AI Ayarları', category: 'Hesap', onRun: () => navigateToScreen('profile') },
        {
          id: 'quick-block-math',
          label: 'Hızlı Blok Ekle: Matematik (45 dk)',
          category: 'Hızlı İşlem',
          keywords: 'ekle blok matematik',
          onRun: () => {
            const start = new Date();
            start.setMinutes(0, 0, 0);
            if (start.getHours() >= 22) {
              start.setDate(start.getDate() + 1);
              start.setHours(9);
            } else {
              start.setHours(start.getHours() + 1);
            }
            void addStudyBlock({
              dersAdi: 'Matematik',
              konuNotu: 'Komut paletinden hızlı blok',
              baslangicZamani: start.toISOString(),
              sureDk: 45,
              molaDk: 10,
            });
            navigateToScreen('planner');
          },
        }
      );
      const customTagStore = normalizeCustomTagStore(
        readPowerJson(
          `timecoach_custom_tags_v1_${profile.uid}`,
          DEFAULT_CUSTOM_TAG_STORE
        )
      );
      for (const b of blocks.slice(0, 20)) {
        const tags = customTagStore.blockTags[String(b.blockId)] ?? [];
        list.push({
          id: `srch-blk-${b.blockId}`,
          label: `Blok: ${b.dersAdi}${b.konuNotu ? ` — ${b.konuNotu}` : ''}`,
          category: 'Programda Ara',
          keywords: `${b.dersAdi} ${b.konuNotu ?? ''} ${b.durum} ${tags.map((t) => `#${t} ${t}`).join(' ')}`,
          onRun: () => navigateToScreen('planner'),
        });
      }
      for (const m of academicState.mistakeCards.slice(0, 20)) {
        const tags = customTagStore.mistakeTags[m.id] ?? [];
        list.push({
          id: `srch-ms-${m.id}`,
          label: `Yanlış Kartı: ${m.dersAdi} — ${m.konu}`,
          category: 'Yanlış Kutusunda Ara',
          keywords: `${m.dersAdi} ${m.konu} ${m.hataNedeni} ${m.notMetni} ${tags.map((t) => `#${t} ${t}`).join(' ')}`,
          onRun: () => navigateToScreen('review', { reviewTab: 'mistakes' }),
        });
      }
    } else if (profile.rol === 'veli') {
      list.push(
        { id: 'p-overview', label: 'Genel Bakış & Olumlu Takvim', category: 'Veli Paneli', onRun: () => navigateToScreen('parent_overview') },
        { id: 'p-schedule', label: 'Program, Telafi & Sınav Haftası Ev Planı', category: 'Veli Paneli', onRun: () => navigateToScreen('parent_schedule') },
        { id: 'p-academic', label: 'Deneme & Müfredat', category: 'Veli Paneli', onRun: () => navigateToScreen('parent_academic') },
        { id: 'p-approvals', label: 'Odak Onayları', category: 'Veli Paneli', onRun: () => navigateToScreen('parent_approvals') },
        { id: 'p-contract', label: 'Sözleşme & Ödül', category: 'Veli Paneli', onRun: () => navigateToScreen('parent_contract') },
        { id: 'p-messages', label: 'Duyuru, Mesajlar & Randevu Talebi', category: 'Veli Paneli', keywords: 'görüşme randevu', onRun: () => navigateToScreen('parent_announcements') },
        { id: 'p-profile', label: 'Profilim & KVKK', category: 'Hesap', onRun: () => navigateToScreen('profile') }
      );
      for (const s of linkedStudents) {
        list.push({
          id: `p-stu-${s.ogrenciUserId}`,
          label: `Öğrenci Seç: ${s.adSoyad}`,
          category: 'Öğrenciler',
          onRun: () => {
            setSelectedParentStudentId(s.ogrenciUserId);
            navigateToScreen('parent_overview');
          },
        });
      }
    } else {
      list.push(
        { id: 't-classes', label: 'Sınıflar, Öğrenciler & Yoklama', category: 'Öğretmen Paneli', keywords: 'yoklama checklist', onRun: () => navigateToScreen('teacher_classes') },
        { id: 't-assignments', label: 'Ödevler', category: 'Öğretmen Paneli', onRun: () => navigateToScreen('teacher_assignments') },
        { id: 't-announcements', label: 'Duyuru & Blok Ata', category: 'Öğretmen Paneli', onRun: () => navigateToScreen('teacher_announcements') },
        { id: 't-analytics', label: 'Analiz, Raporlar & Sınav Şablonu', category: 'Öğretmen Paneli', keywords: 'şablon grafik', onRun: () => navigateToScreen('teacher_analytics') },
        { id: 't-intervention', label: 'Müdahale, Harita & Gözlem Notları', category: 'Öğretmen Paneli', keywords: 'ısı haritası not', onRun: () => navigateToScreen('teacher_intervention') },
        { id: 't-messages', label: 'Veli Mesajları & Görüşme Talepleri', category: 'Öğretmen Paneli', keywords: 'randevu görüşme', onRun: () => navigateToScreen('teacher_messages') },
        { id: 't-profile', label: 'Profilim & KVKK', category: 'Hesap', onRun: () => navigateToScreen('profile') }
      );
      const seen = new Set<number>();
      for (const g of classGroups) {
        for (const u of g.uyeler ?? []) {
          if (seen.has(u.userId)) continue;
          seen.add(u.userId);
          list.push({
            id: `t-stu-${u.userId}`,
            label: `${u.adSoyad} (${g.grupAdi})`,
            category: 'Öğrenci Ara',
            onRun: () => navigateToScreen('teacher_intervention'),
          });
        }
      }
    }
    return list;
  }, [
    academicState.mistakeCards,
    addStudyBlock,
    blocks,
    classGroups,
    linkedStudents,
    navigateToScreen,
    profile,
  ]);

  const handleMarkAllNotificationsRead = useCallback(() => {
    if (!notifStorageKey) return;
    const store = typeof window !== 'undefined' ? window.localStorage : null;
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      for (const item of unifiedNotifications) {
        next.add(item.id);
      }
      saveReadNotificationIds(store, notifStorageKey, next);
      return next;
    });
  }, [notifStorageKey, unifiedNotifications]);

  const handleSelectUnifiedNotification = useCallback(
    (item: UnifiedNotificationItem) => {
      if (notifStorageKey) {
        const store = typeof window !== 'undefined' ? window.localStorage : null;
        setReadNotifIds((prev) => {
          const next = new Set(prev);
          next.add(item.id);
          saveReadNotificationIds(store, notifStorageKey, next);
          return next;
        });
      }
      navigateToScreen(
        item.targetScreen,
        item.targetCommunitySection
          ? { communitySection: item.targetCommunitySection }
          : undefined
      );
    },
    [navigateToScreen, notifStorageKey]
  );

  // Tarayıcı Geri/İleri düğmesi ve bfcache koruması
  useEffect(() => {
    const handlePopState = () => {
      clearAllNotifications();
      const nextPath = window.location.pathname;
      setRoutePath(nextPath);
      const next = parseAppRoute(nextPath);
      if (next.kind === 'screen' && profile) {
        const resolved = resolveScreenForPathAndRole(next.path, profile.rol);
        setCurrentScreen(resolved.screen);
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        clearAllNotifications();
        const hasDemoSession = Boolean(readStoredDemoSession());
        if (authMode === 'unauthenticated' && !hasDemoSession) {
          focusSoundEngine.stop();
          setActiveFocusBlock(null);
          setIsFocusRunning(false);
          navigateToPath('/giris', true);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [authMode, clearAllNotifications, navigateToPath, profile]);

  // Oturum ve URL senkronizasyonu (F5 derin bağlantı korunur, çıkışta /giris'e yönlendirilir)
  useEffect(() => {
    if (authMode === 'loading') return;

    if (authMode === 'unauthenticated' || !profile) {
      focusSoundEngine.stop();
      setActiveFocusBlock(null);
      setIsFocusRunning(false);
      setCurrentScreen('planner');
      if (parsedRoute.kind === 'root' || parsedRoute.kind === 'screen') {
        navigateToPath('/giris', true);
      }
      return;
    }

    // Oturum açıkken 404 sayfası özel olarak gösterilmeye devam eder;
    // "/" veya "/giris" konumunda ise varsayılan panele (/program) yönlendirilir.
    if (parsedRoute.kind === 'root' || parsedRoute.kind === 'login') {
      const defaultScreen = getDefaultScreenForRole(profile.rol);
      setCurrentScreen(defaultScreen);
      navigateToPath(getRouteForScreen(defaultScreen), true);
      return;
    }

    if (parsedRoute.kind === 'screen') {
      const resolved = resolveScreenForPathAndRole(parsedRoute.path, profile.rol);
      setCurrentScreen(resolved.screen);
      if (resolved.redirected) {
        navigateToPath(resolved.canonicalPath, true);
      }
    }
  }, [authMode, navigateToPath, parsedRoute, profile]);

  // Sekme Focus'tan çıkarsa ses motorunu güvenle durdur
  useEffect(() => {
    if (currentScreen !== 'focus') {
      focusSoundEngine.stop();
      setIsFocusRunning(false);
    }
  }, [currentScreen]);

  // Giriş, rol paneli veya aktif sayfa geçişlerinde sayfayı en üste hizala
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [authMode, profile?.rol, currentScreen, parsedRoute.kind]);

  if (authMode === 'loading') {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-6 transition-colors ${
          isDark
            ? 'tc-blueprint-grid-dark text-slate-100'
            : 'tc-blueprint-grid-light text-slate-900'
        }`}
      >
        <div className="text-center space-y-2">
          <BrandLogo variant="full" size="lg" className="mx-auto" />
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Çalışma alanı hazırlanıyor...
          </p>
        </div>
      </div>
    );
  }

  // Tanımsız rotalar için özel 404 Sayfası
  if (parsedRoute.kind === 'not_found') {
    const defaultScreen = profile ? getDefaultScreenForRole(profile.rol) : 'planner';
    const returnPath =
      authMode === 'unauthenticated' || !profile ? '/giris' : getRouteForScreen(defaultScreen);
    return (
      <div
        className={`min-h-screen flex flex-col transition-colors ${
          isDark
            ? 'tc-blueprint-grid-dark text-slate-100'
            : 'tc-blueprint-grid-light text-slate-900'
        }`}
      >
        <header className="tc-glass-header sticky top-0 z-30">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
            <GlassInteractiveButton
              onClick={() => {
                setCurrentScreen(defaultScreen);
                navigateToPath(returnPath);
              }}
              contentClassName="relative z-10 flex items-center"
              className="rounded-xl px-1.5 py-1 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <BrandLogo variant="responsive" size="md" />
            </GlassInteractiveButton>
            <ThemeA11yControls />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-16">
          <section
            aria-labelledby="not-found-title"
            className="tc-glass-panel w-full overflow-hidden rounded-2xl"
          >
            <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
            <div className="p-8 sm:p-10 text-center space-y-5">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-300">
                <Compass className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <p className="font-mono-tabular text-xs font-bold uppercase tracking-widest text-sky-800 dark:text-sky-300">
                  404 · Sayfa Bulunamadı
                </p>
                <h1
                  id="not-found-title"
                  className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl"
                >
                  Aradığın sayfa bulunamadı
                </h1>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  <span className="font-mono-tabular font-semibold">{parsedRoute.path}</span> adresi uygulamada tanımlı değil. Aşağıdaki düğmeyle doğrudan çalışma alanına dönebilirsin.
                </p>
              </div>
              <div className="pt-2 flex justify-center">
                <GlassActionButton
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    clearAllNotifications();
                    setCurrentScreen(defaultScreen);
                    navigateToPath(returnPath);
                  }}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Ana Sayfaya Dön
                </GlassActionButton>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (authMode === 'unauthenticated' || !profile) {
    return (
      <AuthScreen
        onGoogleSignIn={signInWithGoogle}
        onEmailSignIn={signInWithEmail}
        onEmailSignUp={signUpWithEmail}
        onPasswordReset={sendPasswordReset}
        onClearError={clearError}
        isBusy={isBusy}
        errorMessage={errorMessage}
        statusMessage={statusNotice}
      />
    );
  }

  const handleStartFocus = (block: StudyBlock) => {
    setActiveFocusBlock(block);
    navigateToScreen('focus');
  };

  const handleLogout = () => {
    focusSoundEngine.stop();
    clearAllNotifications();
    setIsFocusRunning(false);
    void logout().then(() => navigateToPath('/giris', true));
  };

  const handleBoostSubjectBlock = async (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => {
    const sureDk = options?.sureDk || profile.oturumSuresiDk || 50;
    const start =
      familyBusyWindows.length > 0
        ? pickSlotAvoidingFamilyWindows({
            existingBlocks: blocks,
            busyWindows: familyBusyWindows,
            durationDk: sureDk,
            minDayOffset: 1,
            preferredHour: 18,
          })
        : pickNextOpenStudySlot({
            existingBlocks: blocks,
            durationDk: sureDk,
            dayOffset: 1,
            preferredStartHour: 18,
          });
    await addStudyBlock({
      dersAdi,
      konuNotu: options?.konuNotu || 'Deneme Net Analizi · Eksik Konu Pekiştirme',
      baslangicZamani: start.toISOString(),
      sureDk,
      molaDk: profile.molaSuresiDk || 10,
    });
  };

  const handleAddCurriculumTopicBlock = async (dersAdi: string, topic: string) => {
    const sureDk = profile.oturumSuresiDk || 50;
    const start =
      familyBusyWindows.length > 0
        ? pickSlotAvoidingFamilyWindows({
            existingBlocks: blocks,
            busyWindows: familyBusyWindows,
            durationDk: sureDk,
            minDayOffset: 1,
            preferredHour: 17,
          })
        : pickNextOpenStudySlot({
            existingBlocks: blocks,
            durationDk: sureDk,
            dayOffset: 1,
            preferredStartHour: 17,
          });
    await addStudyBlock({
      dersAdi,
      konuNotu: `Müfredat Konusu: ${topic}`,
      baslangicZamani: start.toISOString(),
      sureDk,
      molaDk: profile.molaSuresiDk || 10,
    });
  };

  const dueMistakesCount = academicState.mistakeCards.filter((c) => isMistakeReviewDue(c)).length;
  const pendingApprovalsCount = pendingFocusApprovals.filter((r) => r.durum === 'bekliyor').length;

  const parentSection: ParentDashboardSection =
    currentScreen === 'parent_schedule'
      ? 'schedule'
      : currentScreen === 'parent_academic'
      ? 'academic'
      : currentScreen === 'parent_approvals'
      ? 'approvals'
      : currentScreen === 'parent_contract'
      ? 'contract'
      : currentScreen === 'parent_announcements'
      ? 'announcements'
      : currentScreen === 'profile'
      ? 'profile'
      : 'overview';

  const teacherSection: TeacherDashboardSection =
    currentScreen === 'teacher_assignments'
      ? 'assignments'
      : currentScreen === 'teacher_announcements'
      ? 'announcements'
      : currentScreen === 'teacher_analytics'
      ? 'analytics'
      : currentScreen === 'teacher_intervention'
      ? 'intervention'
      : currentScreen === 'teacher_messages'
      ? 'messages'
      : currentScreen === 'profile'
      ? 'profile'
      : 'classes';

  const blockedSites =
    profile.haftalikMusaitlik?.dikkatDagiticiSiteler ??
    defaultAvailability.dikkatDagiticiSiteler;

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div
        className={`min-h-screen flex flex-col md:flex-row transition-colors ${
          isDark
            ? 'tc-blueprint-grid-dark text-slate-100'
            : 'tc-blueprint-grid-light text-slate-900'
        }`}
      >
      <SidebarShell
        role={profile.rol}
        userName={profile.adSoyad}
        authMode={authMode}
        currentScreen={currentScreen}
        onNavigate={(screen) => navigateToScreen(screen)}
        onSmartPlanSuggest={() => navigateToScreen('coach')}
        onLogout={handleLogout}
        focusRunning={isFocusRunning}
        dueMistakesCount={dueMistakesCount}
        pendingApprovalsCount={pendingApprovalsCount}
        isOnline={isOnline}
        canInstallPwa={canInstall}
        isIosInstallable={isIOS && !isInstalled && !canInstall}
        onInstallPwa={() => void promptInstall()}
        headerRightSlot={
          <NotificationCenterBell
            compact
            items={unifiedNotifications}
            onSelectItem={handleSelectUnifiedNotification}
            onMarkAllRead={handleMarkAllNotificationsRead}
          />
        }
      />

      <div className="flex-1 min-w-0">
        <main className="mx-auto w-full max-w-5xl p-6 space-y-6 pb-20 md:pb-10">
          <div className="hidden md:flex items-center justify-end gap-2.5 print:hidden">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Hızlı komut paletini aç (Ctrl+K)"
              className="tc-glass-btn-secondary inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <span>Hızlı Ara</span>
              <kbd className="rounded border border-slate-300/80 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-500 dark:border-slate-600 dark:text-slate-400">
                Ctrl+K
              </kbd>
            </button>
            <NotificationCenterBell
              items={unifiedNotifications}
              onSelectItem={handleSelectUnifiedNotification}
              onMarkAllRead={handleMarkAllNotificationsRead}
            />
          </div>
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
            >
              <span>{errorMessage}</span>
              <GlassInteractiveButton
                onClick={clearError}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg font-semibold underline underline-offset-2 shrink-0 min-h-[36px] px-2 hover:bg-red-100/70 dark:hover:bg-red-900/40"
              >
                Kapat
              </GlassInteractiveButton>
            </div>
          )}

          {statusNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <span>{statusNotice}</span>
              <GlassInteractiveButton
                onClick={clearNotice}
                contentClassName="relative z-10 inline-flex items-center"
                className="rounded-lg font-semibold underline underline-offset-2 shrink-0 min-h-[36px] px-2 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40"
              >
                Kapat
              </GlassInteractiveButton>
            </div>
          )}

          <Suspense
            fallback={
              <div className="tc-glass-panel rounded-2xl p-8 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
                Ekran yükleniyor...
              </div>
            }
          >
            {profile.rol === 'veli' && canAccessCapability(profile.rol, 'parent:students_read') ? (
              <GlassPanelTransition key={`parent-${parentSection}`}>
                <ParentDashboardView
                  profile={profile}
                  authMode={authMode}
                  activeSection={parentSection}
                  linkedStudents={linkedStudents}
                  selectedStudentId={selectedParentStudentId}
                  onSelectStudentId={setSelectedParentStudentId}
                  pendingFocusApprovals={pendingFocusApprovals}
                  approvalHistory={approvalHistory}
                  parentTeacherMessages={parentTeacherMessages}
                  requireParentFocusApproval={requireParentFocusApproval}
                  onToggleRequireParentFocusApproval={setRequireParentFocusApproval}
                  autonomyLevel={autonomyLevel}
                  onChangeAutonomyLevel={setAutonomyLevelMode}
                  familyBusyWindows={familyBusyWindows}
                  onUpdateFamilyBusyWindows={updateFamilyBusyWindows}
                  celebratedMilestoneIds={celebratedMilestoneIds}
                  onCelebrateMilestone={celebrateFamilyMilestone}
                  isBusy={isBusy}
                  onRedeemCode={redeemParentCode}
                  onUnlinkStudent={unlinkStudentFromParent}
                  onResolveFocusApproval={resolveParentFocusApproval}
                  onApproveRecoveryPlan={approveParentRecoveryPlan}
                  onDeliverContractReward={deliverContractReward}
                  onResetDemo={resetDemoData}
                  onExportData={exportMyData}
                  onDeleteAccount={deleteMyAccount}
                  onSaveGoalContract={saveGoalContract}
                  onSendParentTeacherMessage={sendParentTeacherMessage}
                  onOpenAcademic={() => navigateToScreen('parent_academic')}
                />
              </GlassPanelTransition>
            ) : profile.rol === 'ogretmen' &&
              canAccessCapability(profile.rol, 'teacher:pilot_stats') ? (
              <GlassPanelTransition key={`teacher-${teacherSection}`}>
                <TeacherDashboardView
                  profile={profile}
                  authMode={authMode}
                  activeSection={teacherSection}
                  isBusy={isBusy}
                  stats={teacherStats}
                  microInterventions={teacherMicroInterventions}
                  classGroups={classGroups}
                  parentTeacherMessages={parentTeacherMessages}
                  onSelectPilotGroupFilter={fetchTeacherPilotStatsForGroup}
                  onFetchStudentDetail={fetchTeacherStudentDetail}
                  onAssignStudyBlocks={assignTeacherStudyBlocks}
                  onSendParentTeacherMessage={sendParentTeacherMessage}
                  onCreateGroup={createGroup}
                  onUpdateGroup={updateGroup}
                  onDeleteGroup={deleteGroup}
                  onRemoveStudentFromGroup={removeStudentFromGroup}
                  onJoinGroup={joinGroupByCode}
                  onCreateAssignment={createAssignment}
                  onUpdateAssignment={updateAssignment}
                  onDeleteAssignment={deleteAssignment}
                  onSubmitAssignment={submitAssignment}
                  onGradeSubmission={gradeSubmission}
                  onCreateAnnouncement={createClassAnnouncement}
                  onDeleteAnnouncement={deleteClassAnnouncement}
                  onExportData={exportMyData}
                  onDeleteAccount={deleteMyAccount}
                  hasActiveAiProvider={Boolean(activeAiConnection)}
                  onAnalyzeAssignment={analyzeAssignmentWithAi}
                  teacherTemplates={teacherTemplates}
                  onSaveTeacherTemplate={saveTeacherTemplateCloud}
                  onDeleteTeacherTemplate={deleteTeacherTemplateCloud}
                  onShareTeacherTemplate={shareTeacherTemplateCode}
                  onImportTeacherTemplateByCode={importTeacherTemplateByCode}
                  initialMessageDraft={teacherMessageDraft}
                  onPrepareParentMessage={(draft) => {
                    setTeacherMessageDraft(draft);
                    navigateToScreen('teacher_messages');
                  }}
                  onClearMessageDraft={() => setTeacherMessageDraft(null)}
                  onProposeJointGoal={async ({
                    ogrenciUserId,
                    ogrenciAdSoyad,
                    haftalikOdakHedefDk,
                    haftalikBlokHedef,
                    odulHedefi,
                    note,
                  }) => {
                    const messageBody = formatTeacherGoalProposalMessageBody({
                      haftalikOdakHedefDk,
                      haftalikBlokHedef,
                      odulHedefi,
                      note,
                    });
                    await sendParentTeacherMessage({
                      ogrenciUserId,
                      ogrenciAdSoyad: ogrenciAdSoyad ?? null,
                      baslik: 'Ortak Haftalık Hedef Önerisi',
                      icerik: messageBody,
                    });
                    if (authMode === 'demo') {
                      const proposal = buildJointGoalProposalPatch({
                        ogrenciUserId,
                        proposerRole: 'ogretmen',
                        haftalikOdakHedefDk,
                        haftalikBlokHedef,
                        odulHedefi,
                        note,
                      });
                      if (proposal.ok && proposal.patch) {
                        await saveGoalContract(proposal.patch);
                      }
                    }
                  }}
                />
              </GlassPanelTransition>
            ) : (
              <GlassPanelTransition key={`student-${currentScreen}`}>
              {currentScreen === 'planner' &&
                canAccessCapability(profile.rol, 'planner:read') && (
                  <div className="space-y-6">
                  <CustomTagAndGlobalSearchBar
                    userKey={profile.uid}
                    blocks={blocks}
                    mistakeCards={academicState.mistakeCards}
                    onNavigate={(target) =>
                      navigateToScreen(
                        target,
                        target === 'review' ? { reviewTab: 'mistakes' } : undefined
                      )
                    }
                  />
                  <WeeklyPlannerView
                    profile={profile}
                    xpTotal={xpTotal}
                    blocks={blocks}
                    sessions={sessions}
                    analysis={analysis}
                    latestCoachLog={coachLogs[0] ?? null}
                    academicState={academicState}
                    goalContract={goalContract}
                    isBusy={isBusy}
                    onStartFocus={handleStartFocus}
                    onAddBlock={addStudyBlock}
                    onUpdateBlock={updateStudyBlock}
                    onDeleteBlock={removeStudyBlock}
                    onBulkAddBlocks={bulkAddStudyBlocks}
                    onApplyRescueWeek={applyRescuedBlocks}
                    onApplyAutopilotPlan={applyAutopilotPlan}
                    onRespondCoach={respondToCoachLog}
                    onSaveAvailabilityAndGenerate={async (haftalikMusaitlik, smartBalance) => {
                      await saveProfileAndGeneratePlan({
                        adSoyad: profile.adSoyad,
                        sinifDuzeyi: profile.sinifDuzeyi,
                        hedefSinav: profile.hedefSinav,
                        gunlukHedefDk: profile.gunlukHedefDk,
                        oturumSuresiDk: profile.oturumSuresiDk,
                        molaSuresiDk: profile.molaSuresiDk,
                        haftalikMusaitlik,
                        smartBalance,
                      });
                    }}
                    onOpenCoachTab={() => navigateToScreen('coach')}
                    onOpenCurriculum={() =>
                      navigateToScreen('review', { reviewTab: 'curriculum' })
                    }
                    onAddExamEvent={addExamEvent}
                    onDeleteExamEvent={deleteExamEvent}
                    remindersSupported={remindersSupported}
                    remindersEnabled={remindersEnabled}
                    reminderPermission={reminderPermission}
                    reminderAlertsCount={remindersDueSummary.totalAlertsCount}
                    nudgePreview={remindersDueSummary.previewNudge}
                    onToggleReminders={toggleReminders}
                    onSendSampleNudge={sendSampleNudgeNow}
                    onSaveGoalContract={saveGoalContract}
                    familyBusyWindows={familyBusyWindows}
                    autonomyLevel={autonomyLevel}
                    celebratedMilestoneIds={celebratedMilestoneIds}
                    onActivateRestDay={activateRestDayFreeze}
                    onOpenSmartOnboarding={() => setShowSmartOnboarding(true)}
                  />
                  <CollapsibleToolCard
                    title="Haftalık Özet Bülteni & Yazdırılabilir Özet"
                    summary={`${analysis.totalFocusedMinutes} dk odak · ${blocks.filter((b) => b.durum === 'tamamlandi' || b.durum === 'kurtarildi').length}/${blocks.length} blok tamamlandı`}
                  >
                    <WeeklyDigestNewsletterCard
                      userKey={profile.uid}
                      role="ogrenci"
                      displayName={profile.adSoyad}
                      completedMinutes={analysis.totalFocusedMinutes}
                      completedBlocks={
                        blocks.filter((b) => b.durum === 'tamamlandi' || b.durum === 'kurtarildi')
                          .length
                      }
                      totalBlocks={blocks.length}
                      latestNet={academicState.trialExams[0]?.toplamNet ?? null}
                    />
                  </CollapsibleToolCard>
                  </div>
                )}

              {currentScreen === 'exams' && (
                <StudentExamsPage
                  profile={profile}
                  academicState={academicState}
                  onUpdateTargetNet={updateTargetNet}
                  onAddTrialExam={addTrialExam}
                  onDeleteTrialExam={deleteTrialExam}
                  onBoostSubjectBlock={handleBoostSubjectBlock}
                  onUpdateCurriculumStatus={updateCurriculumTopicStatus}
                  onAddMistakeCard={addMistakeCard}
                  existingBlocks={blocks}
                  sessions={sessions}
                  onApplyRemedialPlan={applyAutopilotPlan}
                />
              )}

              {currentScreen === 'review' && (
                <StudentReviewPage
                  profile={profile}
                  academicState={academicState}
                  sessions={sessions}
                  hasActiveAiProvider={Boolean(activeAiConnection)}
                  initialSubTab={reviewInitialTab}
                  onAddMistakeCard={addMistakeCard}
                  onExtractMistakeCard={extractMistakeCardFromMedia}
                  onAdvanceMistakeCard={advanceMistakeCard}
                  onReviewMistakeSM2={reviewMistakeCardSM2}
                  onUpdateMistakeCardFields={updateMistakeCardFields}
                  onDeleteMistakeCard={deleteMistakeCard}
                  onScheduleMistakeReview={scheduleMistakeReviewBlock}
                  onGenerateMiniQuiz={generateMiniQuiz}
                  onUpdateCurriculumStatus={updateCurriculumTopicStatus}
                  onAddTopicBlock={handleAddCurriculumTopicBlock}
                  onBoostSubjectBlock={handleBoostSubjectBlock}
                />
              )}

              {currentScreen === 'focus' && (
                <FocusModeView
                  profile={profile}
                  blocks={blocks}
                  sessions={sessions}
                  blockedSites={blockedSites}
                  activeBlock={
                    activeFocusBlock
                      ? blocks.find(
                          (b) =>
                            b.blockId === activeFocusBlock.blockId && b.durum === 'bekliyor'
                        ) ?? null
                      : null
                  }
                  hasLinkedParent={hasLinkedParent}
                  requireParentFocusApproval={requireParentFocusApproval}
                  pendingFocusApprovals={pendingFocusApprovals}
                  approvalHistory={approvalHistory}
                  onSelectBlock={setActiveFocusBlock}
                  onSessionSaved={async (payload) => {
                    const res = await completeFocusSession(payload);
                    if (res.status === 'saved') {
                      setActiveFocusBlock(null);
                    }
                    return res;
                  }}
                  onUpdateSound={updateFocusSound}
                  onRunningChange={setIsFocusRunning}
                  onAwardXp={awardXp}
                  activeAiConnection={activeAiConnection}
                  lastModelUsed={lastModelUsed}
                  onAskQuestion={askFocusCoachQuestion}
                  onAddMistakeCard={addMistakeCard}
                  onExtractMistakeCard={extractMistakeCardFromMedia}
                  onGenerateMiniQuiz={generateMiniQuiz}
                  onOpenAiSettings={() => navigateToScreen('profile')}
                  focusReflections={academicState.focusReflections}
                  mistakeCards={academicState.mistakeCards}
                  onSaveReflection={saveFocusReflection}
                />
              )}

              {currentScreen === 'coach' && (
                <AiCoachPanel
                  profile={profile}
                  blocks={blocks}
                  sessions={sessions}
                  analysis={analysis}
                  coachLogs={coachLogs}
                  presetMessages={presetMessages}
                  guideMessages={guideMessages}
                  defaultAvailability={defaultAvailability}
                  activeAiConnection={activeAiConnection}
                  lastModelUsed={lastModelUsed}
                  accessToken={accessToken}
                  demoGeminiApiKey={demoGeminiApiKey}
                  isBusy={isBusy}
                  isDemoMode={authMode === 'demo'}
                  hasActiveAiProvider={Boolean(activeAiConnection)}
                  onRespondCoach={respondToCoachLog}
                  onSendChatMessage={sendGuideCommand}
                  onLiveStateSync={(payload) => {
                    applyLiveCoachSync(payload);
                    if (payload.focusBlock) {
                      handleStartFocus(payload.focusBlock);
                    }
                  }}
                  onStartFocus={handleStartFocus}
                  onResetDemo={resetDemoData}
                  onOpenSettings={() => navigateToScreen('profile')}
                  onAskQuestion={askFocusCoachQuestion}
                  onAddMistakeCard={addMistakeCard}
                  onExtractMistakeCard={extractMistakeCardFromMedia}
                />
              )}

              {currentScreen === 'community' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
                        Ortak Odaklanma ve Sınıf Ödev Takibi
                      </p>
                      <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                        Sosyal Odak Odaları ve Sınıflarım
                      </h1>
                    </div>
                    <GlassSegmentedControl<'rooms' | 'classes'>
                      ariaLabel="Topluluk alt bölümleri"
                      roleMode="tablist"
                      layout="wrap"
                      value={communitySection}
                      onChange={handleSetCommunitySection}
                      className="self-start"
                      options={[
                        { id: 'rooms', label: 'Sosyal Odak Odaları' },
                        { id: 'classes', label: 'Sınıf / Dershane Grupları' },
                      ]}
                    />
                  </div>

                    <GlassPanelTransition key={`community-${communitySection}`}>
                      {communitySection === 'rooms' ? (
                        <FocusRoomsView
                          profile={profile}
                          xpTotal={xpTotal}
                          rooms={focusRooms}
                          goalContract={goalContract}
                          totalFocusedMinutes={analysis.totalFocusedMinutes}
                          onCreateRoom={createRoom}
                          onJoinRoom={joinRoomByCode}
                          onModerateRoom={moderateRoom}
                          onSendRoomMessage={sendRoomMessage}
                          onReportMember={reportRoomMember}
                          onControlRoomTimer={controlRoomTimer}
                        />
                      ) : (
                        <div className="space-y-6">
                        {classGroups.length > 0 && (
                          <StudentClassPulseCard
                            classKey={`class_${classGroups[0].grupId}`}
                            classOptions={classGroups.map((g) => ({
                              key: `class_${g.grupId}`,
                              label: g.grupAdi,
                            }))}
                          />
                        )}
                        {classGroups.length > 0 && (
                          <StudentClassSprintCard
                            classGroups={classGroups}
                            studentSeed={profile.id}
                          />
                        )}
                        <ClassGroupsView
                          role="ogrenci"
                          currentUserKey={String(profile.id || profile.uid)}
                          groups={classGroups}
                          onCreateGroup={createGroup}
                          onJoinGroup={joinGroupByCode}
                          onCreateAssignment={createAssignment}
                          onSubmitAssignment={submitAssignment}
                          onGradeSubmission={gradeSubmission}
                          onCreateAnnouncement={createClassAnnouncement}
                          onDeleteAnnouncement={deleteClassAnnouncement}
                          hasActiveAiProvider={Boolean(activeAiConnection)}
                          onAnalyzeAssignment={analyzeAssignmentWithAi}
                        />
                        </div>
                      )}
                    </GlassPanelTransition>
                </div>
              )}

              {currentScreen === 'profile' && (
                <ProfileSetupView
                  profile={profile}
                  xpTotal={xpTotal}
                  authMode={authMode}
                  isBusy={isBusy}
                  apiConnections={apiConnections}
                  nvidiaModels={nvidiaModels}
                  serverGeminiConfigured={serverGeminiConfigured}
                  parentInvite={parentInvite}
                  approvedParents={approvedParents}
                  onSaveProfileInfo={saveProfileInfo}
                  onTestAiConnection={testAiConnection}
                  onLoadNvidiaModels={loadNvidiaModels}
                  onSaveAiConnection={saveAiConnection}
                  onConnectServerGemini={connectServerGemini}
                  onUpdateAiModel={updateAiConnectionModel}
                  onActivateAiConnection={activateAiConnection}
                  onRemoveAiConnection={removeAiConnection}
                  onOpenWizard={() => setShowOnboardingWizard(true)}
                  onGenerateParentCode={generateParentCode}
                  onRevokeParentLink={revokeParentLink}
                  onExportData={exportMyData}
                  onDeleteAccount={deleteMyAccount}
                  onLogout={handleLogout}
                  blocks={blocks}
                  trialExams={academicState.trialExams}
                  onDeleteBlock={removeStudyBlock}
                  onDeleteTrialExam={deleteTrialExam}
                  onOpenSmartOnboarding={() => setShowSmartOnboarding(true)}
                />
              )}

              <ApiSetupWizardModal
                isOpen={showOnboardingWizard}
                onClose={() => setShowOnboardingWizard(false)}
                nvidiaModels={nvidiaModels}
                isBusy={isBusy}
                onTestConnection={testAiConnection}
                onLoadNvidiaModels={loadNvidiaModels}
                onSaveConnection={saveAiConnection}
              />

              {profile.rol === 'ogrenci' && (
                <SmartOnboardingWizardModal
                  isOpen={showSmartOnboarding}
                  onClose={() => setShowSmartOnboarding(false)}
                  profile={profile}
                  isBusy={isBusy}
                  onApplyPlan={async (plan) => {
                    await saveProfileAndGeneratePlan({
                      adSoyad: profile.adSoyad,
                      sinifDuzeyi: plan.sinifDuzeyi,
                      hedefSinav: plan.hedefSinav,
                      gunlukHedefDk: plan.gunlukHedefDk,
                      oturumSuresiDk: plan.oturumSuresiDk,
                      molaSuresiDk: plan.molaSuresiDk,
                      haftalikMusaitlik: plan.haftalikMusaitlik,
                      smartBalance: true,
                    });
                    updateTargetNet(plan.recommendedNet);
                    if (plan.starterBlocks.length > 0) {
                      await bulkAddStudyBlocks(plan.starterBlocks);
                    }
                  }}
                />
              )}
              </GlassPanelTransition>
            )}
          </Suspense>
        </main>
      </div>
      <CommandPaletteModal
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        actions={commandPaletteActions}
      />
    </div>
    </MotionConfig>
  );
}
