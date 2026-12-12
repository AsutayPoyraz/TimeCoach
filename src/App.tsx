// src/App.tsx
// TimeCoach AI ana uygulama kabuğu: URL tabanlı SPA yönlendirme (/giris, /program, /odak, /ai-koc, /odalar, /profil, 404),
// Rol bazlı yetkilendirme, AI Koç, Web Odak Modu, Sosyal Odak Odaları ve Sınıf Grupları.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Compass, SlidersHorizontal, WifiOff } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { TopNav, type ActiveTab } from './components/TopNav';
import { WeeklyPlannerView } from './components/WeeklyPlannerView';
import { FocusModeView } from './components/FocusModeView';
import { AiCoachPanel } from './components/AiCoachPanel';
import { ProfileSetupView } from './components/ProfileSetupView';
import { ApiSetupWizardModal } from './components/ApiSetupWizardModal';
import { ParentDashboardView } from './components/ParentDashboardView';
import { TeacherDashboardView } from './components/TeacherDashboardView';
import { FocusRoomsView } from './components/FocusRoomsView';
import { ClassGroupsView } from './components/ClassGroupsView';
import { ThemeA11yControls } from './components/ThemeA11yControls';
import { useTimeCoach } from './hooks/useTimeCoach';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStudyReminders } from './hooks/useStudyReminders';
import { ThemeA11yProvider, useThemeA11y } from './hooks/useThemeA11y';
import { NotificationProvider } from './hooks/useNotifications';
import { focusSoundEngine } from './utils/focusAudio';
import { toYmdLocal } from './utils/academicFeatures';
import { readStoredDemoSession } from './utils/phase3Features';
import { canAccessCapability } from './utils/security';
import type { StudyBlock } from './types/timecoach';

const ROUTE_TO_TAB: Record<string, ActiveTab> = {
  '/program': 'planner',
  '/odak': 'focus',
  '/ai-koc': 'coach',
  '/odalar': 'community',
  '/profil': 'profile',
};

const TAB_TO_ROUTE: Record<ActiveTab, string> = {
  planner: '/program',
  focus: '/odak',
  coach: '/ai-koc',
  community: '/odalar',
  profile: '/profil',
};

type ParsedRoute =
  | { kind: 'root' }
  | { kind: 'login' }
  | { kind: 'tab'; tab: ActiveTab }
  | { kind: 'not_found'; path: string };

function normalizePathname(raw: string): string {
  const path = (raw || '/').split('?')[0].split('#')[0];
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1).toLocaleLowerCase('tr-TR');
  }
  return path.toLocaleLowerCase('tr-TR');
}

function parseRoute(pathname: string): ParsedRoute {
  const norm = normalizePathname(pathname);
  if (norm === '/' || norm === '') return { kind: 'root' };
  if (norm === '/giris') return { kind: 'login' };
  const matchedTab = ROUTE_TO_TAB[norm];
  if (matchedTab) return { kind: 'tab', tab: matchedTab };
  return { kind: 'not_found', path: pathname };
}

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
  const { isDark } = useThemeA11y();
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
    defaultAvailability,
  } = useTimeCoach();

  const { canInstall, isOnline, promptInstall } = usePWAInstall();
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
  const parsedRoute = useMemo(() => parseRoute(routePath), [routePath]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined') {
      const initial = parseRoute(window.location.pathname);
      if (initial.kind === 'tab') return initial.tab;
    }
    return 'planner';
  });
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
  const [isFocusRunning, setIsFocusRunning] = useState(false);
  const [plannerScrollTrigger, setPlannerScrollTrigger] = useState(0);
  const skipNextScrollResetRef = useRef(false);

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

  const navigateToTab = useCallback(
    (tab: ActiveTab, replace = false) => {
      clearAllNotifications();
      setActiveTab(tab);
      const targetPath = profile && profile.rol !== 'ogrenci' ? '/program' : TAB_TO_ROUTE[tab];
      navigateToPath(targetPath, replace);
    },
    [clearAllNotifications, navigateToPath, profile]
  );

  // Tarayıcı Geri/İleri düğmesi ve bfcache koruması
  useEffect(() => {
    const handlePopState = () => {
      clearAllNotifications();
      setRoutePath(window.location.pathname);
      const next = parseRoute(window.location.pathname);
      if (next.kind === 'tab') {
        setActiveTab(next.tab);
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
  }, [authMode, clearAllNotifications, navigateToPath]);

  // Oturum ve URL senkronizasyonu (F5 derin bağlantı korunur, çıkışta /giris'e yönlendirilir)
  useEffect(() => {
    if (authMode === 'loading') return;

    if (authMode === 'unauthenticated' || !profile) {
      focusSoundEngine.stop();
      setActiveFocusBlock(null);
      setIsFocusRunning(false);
      setActiveTab('planner');
      if (parsedRoute.kind === 'root' || parsedRoute.kind === 'tab') {
        navigateToPath('/giris', true);
      }
      return;
    }

    // Oturum açıkken 404 sayfası özel olarak gösterilmeye devam eder;
    // "/" veya "/giris" konumunda ise varsayılan panele (/program) yönlendirilir.
    if (parsedRoute.kind === 'root' || parsedRoute.kind === 'login') {
      setActiveTab('planner');
      navigateToPath('/program', true);
      return;
    }

    if (parsedRoute.kind === 'tab') {
      const targetTab = profile.rol === 'ogrenci' ? parsedRoute.tab : 'planner';
      setActiveTab(targetTab);
      if (profile.rol !== 'ogrenci' && parsedRoute.tab !== 'planner') {
        navigateToPath('/program', true);
      }
    }
  }, [authMode, navigateToPath, parsedRoute.kind, parsedRoute, profile]);

  // Sekme Focus'tan çıkarsa ses motorunu güvenle durdur
  useEffect(() => {
    if (activeTab !== 'focus') {
      focusSoundEngine.stop();
      setIsFocusRunning(false);
    }
  }, [activeTab]);

  // Faz 2.1: Giriş, rol paneli veya aktif sekme geçişlerinde sayfayı anında en üste hizala
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (skipNextScrollResetRef.current) {
      skipNextScrollResetRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [authMode, profile?.rol, activeTab, parsedRoute.kind]);

  if (authMode === 'loading') {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-6 transition-colors ${
          isDark
            ? 'tc-blueprint-grid-dark text-slate-100'
            : 'tc-blueprint-grid-light text-slate-900'
        }`}
      >
        <div className="text-center">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            TimeCoach AI
          </p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Çalışma alanı hazırlanıyor...
          </p>
        </div>
      </div>
    );
  }

  // Tanımsız rotalar için özel 404 Sayfası
  if (parsedRoute.kind === 'not_found') {
    const returnPath = authMode === 'unauthenticated' || !profile ? '/giris' : '/program';
    return (
      <div
        className={`min-h-screen flex flex-col transition-colors ${
          isDark
            ? 'tc-blueprint-grid-dark text-slate-100'
            : 'tc-blueprint-grid-light text-slate-900'
        }`}
      >
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur-md ${
            isDark
              ? 'border-[#1a202c] bg-[#0a0d12]/95'
              : 'border-slate-200/90 bg-white/95'
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('planner');
                navigateToPath(returnPath);
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                  isDark
                    ? 'border-sky-500/40 bg-sky-950/60 text-sky-400'
                    : 'border-sky-200 bg-sky-50 text-sky-800'
                }`}
                aria-hidden="true"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                TimeCoach AI
              </span>
            </button>
            <ThemeA11yControls />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-16">
          <section
            aria-labelledby="not-found-title"
            className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-[#1f2633] dark:bg-[#11161f]"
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
                <button
                  type="button"
                  onClick={() => {
                    clearAllNotifications();
                    setActiveTab('planner');
                    navigateToPath(returnPath);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-h-[44px]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Ana Sayfaya Dön
                </button>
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
    navigateToTab('focus');
  };

  const handleQuickAction = () => {
    if (profile.rol !== 'ogrenci') {
      focusSoundEngine.stop();
      clearAllNotifications();
      void logout().then(() => navigateToPath('/giris', true));
      return;
    }
    if (isFocusRunning) {
      navigateToTab('focus');
    } else {
      skipNextScrollResetRef.current = true;
      navigateToTab('planner');
      setPlannerScrollTrigger((n) => n + 1);
    }
  };

  const blockedSites =
    profile.haftalikMusaitlik?.dikkatDagiticiSiteler ??
    defaultAvailability.dikkatDagiticiSiteler;

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDark
          ? 'tc-blueprint-grid-dark text-slate-100'
          : 'tc-blueprint-grid-light text-slate-900'
      }`}
    >
      <TopNav
        role={profile.rol}
        activeTab={activeTab}
        onChangeTab={(tab) => navigateToTab(tab)}
        onQuickAction={handleQuickAction}
        focusRunning={isFocusRunning}
        canInstallPwa={canInstall}
        onInstallPwa={() => void promptInstall()}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:py-8 sm:px-6 overflow-x-hidden">
        {!isOnline && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Çevrimdışı mod: Kayıtlı programın ve çalışma kartların yerelde kullanılabilir.
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="font-semibold underline underline-offset-2 shrink-0 min-h-[36px] px-1"
            >
              Kapat
            </button>
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={clearNotice}
              className="font-semibold underline underline-offset-2 shrink-0 min-h-[36px] px-1"
            >
              Kapat
            </button>
          </div>
        )}

        {profile.rol === 'veli' && canAccessCapability(profile.rol, 'parent:students_read') ? (
          <ParentDashboardView
            profile={profile}
            authMode={authMode}
            linkedStudents={linkedStudents}
            pendingFocusApprovals={pendingFocusApprovals}
            approvalHistory={approvalHistory}
            parentTeacherMessages={parentTeacherMessages}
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
          />
        ) : profile.rol === 'ogretmen' &&
          canAccessCapability(profile.rol, 'teacher:pilot_stats') ? (
          <TeacherDashboardView
            profile={profile}
            authMode={authMode}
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
          />
        ) : (
          <>
            {activeTab === 'planner' &&
              canAccessCapability(profile.rol, 'planner:read') && (
              <WeeklyPlannerView
                profile={profile}
                blocks={blocks}
                sessions={sessions}
                analysis={analysis}
                latestCoachLog={coachLogs[0] ?? null}
                academicState={academicState}
                goalContract={goalContract}
                isBusy={isBusy}
                scrollToConfigTrigger={plannerScrollTrigger}
                onStartFocus={handleStartFocus}
                onAddBlock={addStudyBlock}
                onUpdateBlock={updateStudyBlock}
                onDeleteBlock={removeStudyBlock}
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
                onOpenCoachTab={() => navigateToTab('coach')}
                onAddTrialExam={addTrialExam}
                onDeleteTrialExam={deleteTrialExam}
                onUpdateTargetNet={updateTargetNet}
                onAddMistakeCard={addMistakeCard}
                onExtractMistakeCard={extractMistakeCardFromMedia}
                onAdvanceMistakeCard={advanceMistakeCard}
                onDeleteMistakeCard={deleteMistakeCard}
                onScheduleMistakeReview={scheduleMistakeReviewBlock}
                onGenerateMiniQuiz={generateMiniQuiz}
                hasActiveAiProvider={Boolean(activeAiConnection)}
                onUpdateCurriculumStatus={updateCurriculumTopicStatus}
                onAddExamEvent={addExamEvent}
                onDeleteExamEvent={deleteExamEvent}
                remindersSupported={remindersSupported}
                remindersEnabled={remindersEnabled}
                reminderPermission={reminderPermission}
                reminderAlertsCount={remindersDueSummary.totalAlertsCount}
                nudgePreview={remindersDueSummary.previewNudge}
                onToggleReminders={toggleReminders}
                onSendSampleNudge={sendSampleNudgeNow}
              />
            )}

            {activeTab === 'focus' && (
              <FocusModeView
                profile={profile}
                blocks={blocks}
                sessions={sessions}
                blockedSites={blockedSites}
                activeBlock={activeFocusBlock}
                hasLinkedParent={hasLinkedParent}
                pendingFocusApprovals={pendingFocusApprovals}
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
                activeAiConnection={activeAiConnection}
                lastModelUsed={lastModelUsed}
                onAskQuestion={askFocusCoachQuestion}
                onAddMistakeCard={addMistakeCard}
                onExtractMistakeCard={extractMistakeCardFromMedia}
                onGenerateMiniQuiz={generateMiniQuiz}
                onOpenAiSettings={() => navigateToTab('profile')}
              />
            )}

            {activeTab === 'coach' && (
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
                onOpenSettings={() => navigateToTab('profile')}
                onAskQuestion={askFocusCoachQuestion}
                onAddMistakeCard={addMistakeCard}
                onExtractMistakeCard={extractMistakeCardFromMedia}
              />
            )}

            {activeTab === 'community' && (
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
                  <div
                    role="tablist"
                    aria-label="Topluluk alt bölümleri"
                    className="inline-flex flex-wrap rounded-full border border-slate-200 bg-slate-100 p-1 self-start dark:border-[#1f2633] dark:bg-[#0d1017]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={communitySection === 'rooms'}
                      onClick={() => handleSetCommunitySection('rooms')}
                      className={`rounded-full px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                        communitySection === 'rooms'
                          ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                          : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      Sosyal Odak Odaları
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={communitySection === 'classes'}
                      onClick={() => handleSetCommunitySection('classes')}
                      className={`rounded-full px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                        communitySection === 'classes'
                          ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                          : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      Sınıf / Dershane Grupları
                    </button>
                  </div>
                </div>

                {communitySection === 'rooms' ? (
                  <FocusRoomsView
                    profile={profile}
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
                  <ClassGroupsView
                    role="ogrenci"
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
                )}
              </div>
            )}

            {activeTab === 'profile' && (
              <ProfileSetupView
                profile={profile}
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
                onLogout={() => {
                  focusSoundEngine.stop();
                  clearAllNotifications();
                  void logout().then(() => navigateToPath('/giris', true));
                }}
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
          </>
        )}
      </main>
    </div>
  );
}
