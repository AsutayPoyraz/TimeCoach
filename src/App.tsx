// src/App.tsx
// TimeCoach AI ana uygulama kabuğu: Rol bazlı yönlendirme (Öğrenci, Veli, Öğretmen),
// AI Koç (25 hazır soru + canlı sohbet), Web Odak Modu (C1-D3 + A3 veli onayı),
// Sosyal Odak Odaları (D1), Sınıf/Dershane Grupları (D4) ve API Kurulum Sihirbazı (B5).

import { useEffect, useState } from 'react';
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
import { useTimeCoach } from './hooks/useTimeCoach';
import { ThemeA11yProvider, useThemeA11y } from './hooks/useThemeA11y';
import { NotificationProvider } from './hooks/useNotifications';
import { focusSoundEngine } from './utils/focusAudio';
import { canAccessCapability } from './utils/security';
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
  const { isDark } = useThemeA11y();
  const {
    authMode,
    profile,
    blocks,
    sessions,
    coachLogs,
    apiConnections,
    activeAiConnection,
    nvidiaModels,
    hasLinkedParent,
    pendingFocusApprovals,
    parentInvite,
    approvedParents,
    linkedStudents,
    teacherStats,
    guideMessages,
    presetMessages,
    focusRooms,
    classGroups,
    academicState,
    showOnboardingWizard,
    setShowOnboardingWizard,
    analysis,
    isBusy,
    errorMessage,
    statusNotice,
    clearNotice,
    clearError,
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
    removeStudyBlock,
    completeFocusSession,
    resolveParentFocusApproval,
    testAiConnection,
    loadNvidiaModels,
    saveAiConnection,
    updateAiConnectionModel,
    activateAiConnection,
    removeAiConnection,
    respondToCoachLog,
    sendGuideCommand,
    applyLiveCoachSync,
    accessToken,
    demoGeminiApiKey,
    generateParentCode,
    revokeParentLink,
    redeemParentCode,
    createRoom,
    joinRoomByCode,
    moderateRoom,
    sendRoomMessage,
    reportRoomMember,
    controlRoomTimer,
    createGroup,
    joinGroupByCode,
    createAssignment,
    submitAssignment,
    gradeSubmission,
    createClassAnnouncement,
    deleteClassAnnouncement,
    addTrialExam,
    deleteTrialExam,
    addMistakeCard,
    advanceMistakeCard,
    deleteMistakeCard,
    scheduleMistakeReviewBlock,
    updateCurriculumTopicStatus,
    addExamEvent,
    deleteExamEvent,
    defaultAvailability,
  } = useTimeCoach();

  const [activeTab, setActiveTab] = useState<ActiveTab>('planner');
  const [communitySection, setCommunitySection] = useState<'rooms' | 'classes'>('rooms');
  const [activeFocusBlock, setActiveFocusBlock] = useState<StudyBlock | null>(null);
  const [isFocusRunning, setIsFocusRunning] = useState(false);
  const [plannerScrollTrigger, setPlannerScrollTrigger] = useState(0);

  // Rol değiştiğinde, çıkış yapıldığında veya giriş yapıldığında kullanıcıyı temiz duruma getir
  useEffect(() => {
    if (authMode === 'unauthenticated' || !profile) {
      focusSoundEngine.stop();
      setActiveFocusBlock(null);
      setIsFocusRunning(false);
      setActiveTab('planner');
      return;
    }
    if (profile.rol) {
      setActiveTab('planner');
    }
  }, [authMode, profile, profile?.id, profile?.rol]);

  // Sekme Focus'tan çıkarsa ses motorunu güvenle durdur
  useEffect(() => {
    if (activeTab !== 'focus') {
      focusSoundEngine.stop();
      setIsFocusRunning(false);
    }
  }, [activeTab]);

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

  if (authMode === 'unauthenticated' || !profile) {
    return (
      <AuthScreen
        onGoogleSignIn={signInWithGoogle}
        onEmailSignIn={signInWithEmail}
        onEmailSignUp={signUpWithEmail}
        onPasswordReset={sendPasswordReset}
        isBusy={isBusy}
        errorMessage={errorMessage}
        statusMessage={statusNotice}
      />
    );
  }

  const handleStartFocus = (block: StudyBlock) => {
    setActiveFocusBlock(block);
    setActiveTab('focus');
  };

  const handleQuickAction = () => {
    if (profile.rol !== 'ogrenci') {
      focusSoundEngine.stop();
      void logout();
      return;
    }
    if (isFocusRunning) {
      setActiveTab('focus');
    } else {
      setActiveTab('planner');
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
        onChangeTab={setActiveTab}
        onQuickAction={handleQuickAction}
        focusRunning={isFocusRunning}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:py-8 sm:px-6 overflow-x-hidden">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="font-semibold underline underline-offset-2 shrink-0"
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
              className="font-semibold underline underline-offset-2 shrink-0"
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
            isBusy={isBusy}
            onRedeemCode={redeemParentCode}
            onResolveFocusApproval={resolveParentFocusApproval}
            onResetDemo={resetDemoData}
            onExportData={exportMyData}
            onDeleteAccount={deleteMyAccount}
          />
        ) : profile.rol === 'ogretmen' &&
          canAccessCapability(profile.rol, 'teacher:pilot_stats') ? (
          <TeacherDashboardView
            profile={profile}
            authMode={authMode}
            isBusy={isBusy}
            stats={teacherStats}
            classGroups={classGroups}
            onCreateGroup={createGroup}
            onJoinGroup={joinGroupByCode}
            onCreateAssignment={createAssignment}
            onSubmitAssignment={submitAssignment}
            onGradeSubmission={gradeSubmission}
            onCreateAnnouncement={createClassAnnouncement}
            onDeleteAnnouncement={deleteClassAnnouncement}
            onExportData={exportMyData}
            onDeleteAccount={deleteMyAccount}
          />
        ) : (
          <>
            {activeTab === 'planner' &&
              canAccessCapability(profile.rol, 'planner:read') && (
              <WeeklyPlannerView
                profile={profile}
                blocks={blocks}
                analysis={analysis}
                latestCoachLog={coachLogs[0] ?? null}
                academicState={academicState}
                isBusy={isBusy}
                scrollToConfigTrigger={plannerScrollTrigger}
                onStartFocus={handleStartFocus}
                onAddBlock={addStudyBlock}
                onDeleteBlock={removeStudyBlock}
                onRespondCoach={respondToCoachLog}
                onSaveAvailabilityAndGenerate={async (haftalikMusaitlik) => {
                  await saveProfileAndGeneratePlan({
                    adSoyad: profile.adSoyad,
                    sinifDuzeyi: profile.sinifDuzeyi,
                    hedefSinav: profile.hedefSinav,
                    gunlukHedefDk: profile.gunlukHedefDk,
                    oturumSuresiDk: profile.oturumSuresiDk,
                    molaSuresiDk: profile.molaSuresiDk,
                    haftalikMusaitlik,
                  });
                }}
                onOpenCoachTab={() => setActiveTab('coach')}
                onAddTrialExam={addTrialExam}
                onDeleteTrialExam={deleteTrialExam}
                onAddMistakeCard={addMistakeCard}
                onAdvanceMistakeCard={advanceMistakeCard}
                onDeleteMistakeCard={deleteMistakeCard}
                onScheduleMistakeReview={scheduleMistakeReviewBlock}
                onUpdateCurriculumStatus={updateCurriculumTopicStatus}
                onAddExamEvent={addExamEvent}
                onDeleteExamEvent={deleteExamEvent}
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
                activeAiConnection={activeAiConnection}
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
                onOpenSettings={() => setActiveTab('profile')}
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
                      onClick={() => setCommunitySection('rooms')}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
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
                      onClick={() => setCommunitySection('classes')}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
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
                parentInvite={parentInvite}
                approvedParents={approvedParents}
                onSaveProfileInfo={saveProfileInfo}
                onTestAiConnection={testAiConnection}
                onLoadNvidiaModels={loadNvidiaModels}
                onSaveAiConnection={saveAiConnection}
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
                  void logout();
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
