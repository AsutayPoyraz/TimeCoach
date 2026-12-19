// src/components/StudentAcademicPages.tsx
// Öğrenci panelindeki ayrı sayfalar: /denemeler (Deneme & Net) ve /tekrar (Yanlış Kutusu & Müfredat).

import { useEffect, useState } from 'react';
import type {
  AcademicToolkitState,
  CurriculumTopicStatus,
  FocusSession,
  MiniQuizResult,
  MistakeCard,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  StudyBlock,
  TrialExamType,
  UserProfile,
} from '../types/timecoach';
import { isMistakeReviewDue } from '../utils/academicFeatures';
import {
  CurriculumProgressSection,
  MistakeBoxSection,
  TrialExamsSection,
} from './AcademicToolkitViews';
import { GlassPanelTransition, GlassSegmentedControl } from './GlassMotionControls';
import {
  FlashcardsPanel,
  FormulaSheetPanel,
  OpticalExamPanel,
  QuestionPaceTimerCard,
  StudyBooksPanel,
} from './StudentPowerTools';
import {
  ExamMorningBioPlanCard,
  SolutionOrderStrategyCard,
  TopicCoolingRadarCard,
} from './StudentGrowthExtras';
import {
  MistakeBookletExportCard,
  TargetScoreRoadmapCard,
  VideoResourcesPanel,
} from './AdvancedSuiteTools';
import {
  ConceptMapCanvasCard,
  ExamResultCardScannerCard,
  MistakeLeakTrendCard,
  ObpPlacementCalculatorCard,
  ReadingSpeedTrainerCard,
  SchoolGradesTrackerCard,
} from './StudentExpansionTools';
import {
  ExamPacingPlannerCard,
  PreExamTrapChecklistCard,
  PreferenceSimulatorCard,
  TopicPrerequisitesCard,
} from './StudentExpansionNextTools';
import { ExamRemedialPlanCard } from './QualityEnhancements';
import {
  OfflineStudyPackCard,
  RealTimeFullExamSimulatorCard,
  TopicRoiPriorityMapCard,
} from './StudentPack11Tools';
import {
  ExamAnxietyBrakeCard,
  MistakeScratchpadCard,
  StudyEfficiencyNetPerHourCard,
  TouringStrategySimulatorCard,
} from './StudentPack8Tools';
import {
  ExamHallStressImmunityCard,
  FeynmanVoiceRecallCard,
  RankingLeverageMapCard,
} from './StudentWowTools';

interface StudentExamsPageProps {
  profile: UserProfile;
  academicState: AcademicToolkitState;
  onUpdateTargetNet?: (hedefNet: number | null) => void;
  onAddTrialExam: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
    isBranchExam?: boolean;
    branchSubject?: string | null;
    durationMin?: number | null;
    totalQuestions?: number | null;
    cozumSirasi?: string[];
  }) => void;
  onDeleteTrialExam: (examId: string) => void;
  onBoostSubjectBlock: (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => Promise<void>;
  onUpdateCurriculumStatus?: (topicId: string, status: CurriculumTopicStatus) => void;
  onAddMistakeCard?: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    notMetni: string;
  }) => MistakeCard | void;
  existingBlocks?: StudyBlock[];
  sessions?: FocusSession[];
  onApplyRemedialPlan?: (
    slots: Array<{
      dersAdi: string;
      konuNotu: string;
      baslangicZamani: string;
      sureDk: number;
      molaDk: number;
    }>
  ) => Promise<void>;
}

export function StudentExamsPage({
  profile,
  academicState,
  onUpdateTargetNet,
  onAddTrialExam,
  onDeleteTrialExam,
  onBoostSubjectBlock,
  onUpdateCurriculumStatus,
  onAddMistakeCard,
  existingBlocks = [],
  sessions = [],
  onApplyRemedialPlan,
}: StudentExamsPageProps) {
  const [examsTab, setExamsTab] = useState<'tracking' | 'optical'>('tracking');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Deneme &amp; Net
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Deneme &amp; Net Takibi
          </h1>
        </div>
        <GlassSegmentedControl<'tracking' | 'optical'>
          ariaLabel="Deneme görünümü"
          roleMode="tablist"
          value={examsTab}
          onChange={setExamsTab}
          className="self-start"
          options={[
            { id: 'tracking', label: 'Deneme & Net Analizi' },
            { id: 'optical', label: 'Optik Form Provası' },
          ]}
        />
      </div>

      <GlassPanelTransition key={`exams-${examsTab}`}>
        {examsTab === 'tracking' ? (
          <div className="space-y-6">
            <TrialExamsSection
              exams={academicState.trialExams}
              mistakeCards={academicState.mistakeCards}
              curriculumStatus={academicState.curriculumStatus}
              sinifDuzeyi={profile.sinifDuzeyi}
              hedefSinav={profile.hedefSinav}
              userUid={profile.uid}
              hedefNet={academicState.hedefNet}
              onUpdateTargetNet={onUpdateTargetNet}
              onAddExam={onAddTrialExam}
              onDeleteExam={onDeleteTrialExam}
              onBoostSubjectBlock={onBoostSubjectBlock}
              onUpdateCurriculumStatus={onUpdateCurriculumStatus}
            />
            <ExamRemedialPlanCard
              exams={academicState.trialExams}
              existingBlocks={existingBlocks}
              onApplyRemedialPlan={onApplyRemedialPlan}
            />
            <StudyEfficiencyNetPerHourCard
              blocks={existingBlocks}
              sessions={sessions}
              exams={academicState.trialExams}
            />
            <TouringStrategySimulatorCard
              exams={academicState.trialExams}
              targetExam={profile.hedefSinav}
            />
            <RankingLeverageMapCard
              targetExam={profile.hedefSinav}
              exams={academicState.trialExams}
              mistakeCards={academicState.mistakeCards}
              onAddBoostBlock={async (dersAdi, konuNotu) => {
                await onBoostSubjectBlock(dersAdi, {
                  konuNotu,
                  sureDk: 45,
                });
              }}
            />
            <TopicRoiPriorityMapCard
              targetExam={profile.hedefSinav}
              exams={academicState.trialExams}
              mistakeCards={academicState.mistakeCards}
              onAddTopicBlock={async (dersAdi, topic) => {
                await onBoostSubjectBlock(dersAdi, {
                  konuNotu: `${topic} · Öncelikli çalışma`,
                  sureDk: 45,
                });
              }}
            />
            <OfflineStudyPackCard
              userUid={profile.uid}
              studentName={profile.adSoyad}
              targetExam={profile.hedefSinav}
              blocks={existingBlocks}
              exams={academicState.trialExams}
              mistakeCards={academicState.mistakeCards}
            />
            <ExamResultCardScannerCard
              defaultExamType={
                profile.hedefSinav.toUpperCase().includes('LGS')
                  ? 'LGS'
                  : profile.hedefSinav.toUpperCase().includes('AYT') &&
                    !profile.hedefSinav.toUpperCase().includes('TYT')
                  ? 'AYT'
                  : 'TYT'
              }
              onImportToExams={onAddTrialExam}
            />
            <ObpPlacementCalculatorCard
              userUid={profile.uid}
              targetExam={profile.hedefSinav}
              exams={academicState.trialExams}
            />
            <TargetScoreRoadmapCard
              targetExam={profile.hedefSinav}
              hedefNet={academicState.hedefNet ?? null}
              exams={academicState.trialExams}
            />
            <MistakeLeakTrendCard cards={academicState.mistakeCards} />
            <PreExamTrapChecklistCard cards={academicState.mistakeCards} />
            <PreferenceSimulatorCard userUid={profile.uid} targetExam={profile.hedefSinav} />
            <SolutionOrderStrategyCard exams={academicState.trialExams} />
            <ExamMorningBioPlanCard targetExam={profile.hedefSinav} />
          </div>
        ) : (
          <div className="space-y-6">
            <OpticalExamPanel
              userUid={profile.uid}
              defaultExamType={
                profile.hedefSinav.toUpperCase().includes('LGS')
                  ? 'LGS'
                  : profile.hedefSinav.toUpperCase().includes('AYT') &&
                    !profile.hedefSinav.toUpperCase().includes('TYT')
                  ? 'AYT'
                  : 'TYT'
              }
              onSaveToTrialExams={onAddTrialExam}
              onSendWrongsToMistakes={
                onAddMistakeCard
                  ? (wrongs, examType) => {
                      const grouped = new Map<string, number[]>();
                      for (const w of wrongs) {
                        const list = grouped.get(w.dersAdi) ?? [];
                        list.push(w.questionNumber);
                        grouped.set(w.dersAdi, list);
                      }
                      for (const [dersAdi, nums] of grouped.entries()) {
                        onAddMistakeCard({
                          dersAdi,
                          konu: `${examType} Optik Prova Yanlışları (${nums.length} soru)`,
                          hataNedeni: 'dikkat_hatasi',
                          notMetni: `Cevap anahtarıyla yanlış çıkan soru numaraları: ${nums.join(', ')}.`,
                        });
                      }
                    }
                  : undefined
              }
            />
            <QuestionPaceTimerCard userUid={profile.uid} />
            <RealTimeFullExamSimulatorCard
              defaultExam={profile.hedefSinav}
              onFinished={async ({ examType, elapsedMinutes, label }) => {
                await onBoostSubjectBlock(`${examType} Genel`, {
                  konuNotu: `${label} (${elapsedMinutes} dk simülasyon)`,
                  sureDk: Math.max(15, Math.min(240, elapsedMinutes)),
                });
              }}
            />
            <ExamPacingPlannerCard userUid={profile.uid} examType={profile.hedefSinav} />
            <ExamAnxietyBrakeCard />
            <ExamHallStressImmunityCard />
          </div>
        )}
      </GlassPanelTransition>
    </div>
  );
}

interface StudentReviewPageProps {
  profile: UserProfile;
  academicState: AcademicToolkitState;
  sessions?: FocusSession[];
  hasActiveAiProvider: boolean;
  initialSubTab?: 'mistakes' | 'curriculum' | 'flashcards' | 'books' | 'notes';
  onAddMistakeCard: (input: {
    dersAdi: string;
    konu: string;
    hataNedeni: MistakeReason;
    zorlukSeviyesi?: MistakeDifficulty;
    ipucu?: string | null;
    notMetni: string;
    gorselUrl?: string | null;
  }) => MistakeCard | void;
  onExtractMistakeCard?: (params: {
    mediaMimeType?: string | null;
    mediaBase64?: string | null;
    hintText?: string;
    fileName?: string;
  }) => Promise<MistakeExtractionResult>;
  onAdvanceMistakeCard: (cardId: string) => void;
  onReviewMistakeSM2?: (cardId: string, quality: 1 | 3 | 5) => Promise<unknown>;
  onUpdateMistakeCardFields?: (cardId: string, updates: Partial<MistakeCard>) => void;
  onDeleteMistakeCard: (cardId: string) => void;
  onScheduleMistakeReview: (cardId: string) => Promise<void>;
  onGenerateMiniQuiz?: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  onUpdateCurriculumStatus: (topicId: string, status: CurriculumTopicStatus) => void;
  onAddTopicBlock: (dersAdi: string, topic: string) => Promise<void>;
  onBoostSubjectBlock?: (
    dersAdi: string,
    options?: { konuNotu?: string; sureDk?: number }
  ) => Promise<void>;
}

export function StudentReviewPage({
  profile,
  academicState,
  sessions = [],
  hasActiveAiProvider,
  initialSubTab = 'mistakes',
  onAddMistakeCard,
  onExtractMistakeCard,
  onAdvanceMistakeCard,
  onReviewMistakeSM2,
  onUpdateMistakeCardFields,
  onDeleteMistakeCard,
  onScheduleMistakeReview,
  onGenerateMiniQuiz,
  onUpdateCurriculumStatus,
  onAddTopicBlock,
  onBoostSubjectBlock,
}: StudentReviewPageProps) {
  const [subTab, setSubTab] = useState<'mistakes' | 'curriculum' | 'flashcards' | 'books' | 'notes'>(
    initialSubTab
  );

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const dueMistakesCount = academicState.mistakeCards.filter((c) => isMistakeReviewDue(c)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Yanlış Kutusu &amp; Müfredat
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Yanlış Kutusu &amp; Müfredat
          </h1>
        </div>

        <GlassSegmentedControl<'mistakes' | 'curriculum' | 'flashcards' | 'books' | 'notes'>
          ariaLabel="Tekrar ve müfredat görünümü"
          roleMode="tablist"
          layout="wrap"
          value={subTab}
          onChange={setSubTab}
          className="self-start"
          options={[
            {
              id: 'mistakes',
              label:
                dueMistakesCount > 0
                  ? `Yanlış Kutusu (${dueMistakesCount})`
                  : `Yanlış Kutusu (${academicState.mistakeCards.length})`,
            },
            { id: 'curriculum', label: 'Müfredat' },
            { id: 'flashcards', label: 'Flashcard' },
            { id: 'books', label: 'Kaynaklar' },
            { id: 'notes', label: 'Formül Kağıdı' },
          ]}
        />
      </div>

        <GlassPanelTransition key={`review-${subTab}`}>
          {subTab === 'mistakes' ? (
            <div className="space-y-6">
              <MistakeBoxSection
                cards={academicState.mistakeCards}
                examEvents={academicState.examEvents}
                userUid={profile.uid}
                hasActiveAiProvider={hasActiveAiProvider}
                onAddCard={onAddMistakeCard}
                onExtractFromMedia={onExtractMistakeCard}
                onAdvanceStage={onAdvanceMistakeCard}
                onReviewSM2={onReviewMistakeSM2}
                onUpdateCardFields={onUpdateMistakeCardFields}
                onDeleteCard={onDeleteMistakeCard}
                onScheduleReview={onScheduleMistakeReview}
                onGenerateMiniQuiz={onGenerateMiniQuiz}
                onBoostSubjectBlock={onBoostSubjectBlock}
              />
              <MistakeScratchpadCard
                cards={academicState.mistakeCards}
                onReviewSM2={onReviewMistakeSM2}
                onAdvanceStage={onAdvanceMistakeCard}
              />
              <MistakeBookletExportCard
                studentName={profile.adSoyad}
                targetExam={profile.hedefSinav}
                cards={academicState.mistakeCards}
              />
              <MistakeLeakTrendCard cards={academicState.mistakeCards} />
              <PreExamTrapChecklistCard cards={academicState.mistakeCards} />
            </div>
          ) : subTab === 'curriculum' ? (
            <div className="space-y-6">
              <TopicCoolingRadarCard
                userUid={profile.uid}
                curriculumStatus={academicState.curriculumStatus}
                sessions={sessions}
                mistakeCards={academicState.mistakeCards}
                sinifDuzeyi={profile.sinifDuzeyi}
                hedefSinav={profile.hedefSinav}
                onAddFreshnessBlock={async (dersAdi, konu, sureDk) => {
                  if (onBoostSubjectBlock) {
                    await onBoostSubjectBlock(dersAdi, {
                      konuNotu: `${konu} · Tazelik tekrarı`,
                      sureDk,
                    });
                  } else {
                    await onAddTopicBlock(dersAdi, konu);
                  }
                }}
              />
              <FeynmanVoiceRecallCard
                userUid={profile.uid}
                mistakeCards={academicState.mistakeCards}
                onAddStudyBlock={async (dersAdi, konu) => {
                  if (onBoostSubjectBlock) {
                    await onBoostSubjectBlock(dersAdi, {
                      konuNotu: konu,
                      sureDk: 25,
                    });
                  } else {
                    await onAddTopicBlock(dersAdi, konu);
                  }
                }}
              />
              <CurriculumProgressSection
                statusMap={academicState.curriculumStatus}
                sinifDuzeyi={profile.sinifDuzeyi}
                hedefSinav={profile.hedefSinav}
                onUpdateStatus={onUpdateCurriculumStatus}
                onAddTopicBlock={onAddTopicBlock}
              />
              <TopicPrerequisitesCard
                curriculumStatus={academicState.curriculumStatus}
                onAddTopicBlock={onAddTopicBlock}
              />
            </div>
          ) : subTab === 'flashcards' ? (
            <FlashcardsPanel
              userUid={profile.uid}
              mistakeCards={academicState.mistakeCards}
              curriculumStatus={academicState.curriculumStatus}
            />
          ) : subTab === 'books' ? (
            <div className="space-y-6">
              <StudyBooksPanel
                userUid={profile.uid}
                onAddBookStudyBlock={
                  onBoostSubjectBlock
                    ? async (dersAdi, konuNotu, sureDk) => {
                        await onBoostSubjectBlock(dersAdi, { konuNotu, sureDk });
                      }
                    : undefined
                }
              />
              <SchoolGradesTrackerCard userUid={profile.uid} />
              <ReadingSpeedTrainerCard userUid={profile.uid} />
              <VideoResourcesPanel userUid={profile.uid} />
            </div>
          ) : (
            <div className="space-y-6">
              <FormulaSheetPanel
                userUid={profile.uid}
                studentName={profile.adSoyad}
                mistakeCards={academicState.mistakeCards}
              />
              <ConceptMapCanvasCard userUid={profile.uid} />
            </div>
          )}
        </GlassPanelTransition>
    </div>
  );
}
