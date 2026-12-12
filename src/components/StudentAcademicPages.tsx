// src/components/StudentAcademicPages.tsx
// Öğrenci panelindeki ayrı sayfalar: /denemeler (Deneme & Net) ve /tekrar (Yanlış Kutusu & Müfredat).

import { useEffect, useState } from 'react';
import type {
  AcademicToolkitState,
  CurriculumTopicStatus,
  MiniQuizResult,
  MistakeCard,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  TrialExamType,
  UserProfile,
} from '../types/timecoach';
import { isMistakeReviewDue } from '../utils/academicFeatures';
import {
  CurriculumProgressSection,
  MistakeBoxSection,
  TrialExamsSection,
} from './AcademicToolkitViews';

interface StudentExamsPageProps {
  profile: UserProfile;
  academicState: AcademicToolkitState;
  onUpdateTargetNet?: (hedefNet: number | null) => void;
  onAddTrialExam: (input: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
  }) => void;
  onDeleteTrialExam: (examId: string) => void;
  onBoostSubjectBlock: (dersAdi: string) => Promise<void>;
}

export function StudentExamsPage({
  profile,
  academicState,
  onUpdateTargetNet,
  onAddTrialExam,
  onDeleteTrialExam,
  onBoostSubjectBlock,
}: StudentExamsPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
          {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Deneme &amp; Net Takibi
        </h1>
      </div>

      <TrialExamsSection
        exams={academicState.trialExams}
        hedefNet={academicState.hedefNet}
        onUpdateTargetNet={onUpdateTargetNet}
        onAddExam={onAddTrialExam}
        onDeleteExam={onDeleteTrialExam}
        onBoostSubjectBlock={onBoostSubjectBlock}
      />
    </div>
  );
}

interface StudentReviewPageProps {
  profile: UserProfile;
  academicState: AcademicToolkitState;
  hasActiveAiProvider: boolean;
  initialSubTab?: 'mistakes' | 'curriculum';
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
}

export function StudentReviewPage({
  profile,
  academicState,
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
}: StudentReviewPageProps) {
  const [subTab, setSubTab] = useState<'mistakes' | 'curriculum'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const dueMistakesCount = academicState.mistakeCards.filter((c) => isMistakeReviewDue(c)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-800 dark:text-sky-300">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Yanlış Kutusu &amp; Müfredat
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Tekrar ve müfredat görünümü"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start dark:border-[#1f2633] dark:bg-[#0d1017]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'mistakes'}
            onClick={() => setSubTab('mistakes')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'mistakes'
                ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {dueMistakesCount > 0
              ? `Yanlış Kutusu (${dueMistakesCount} Tekrar)`
              : `Yanlış Kutusu (${academicState.mistakeCards.length})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'curriculum'}
            onClick={() => setSubTab('curriculum')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'curriculum'
                ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Müfredat Haritası
          </button>
        </div>
      </div>

      {subTab === 'mistakes' ? (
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
        />
      ) : (
        <CurriculumProgressSection
          statusMap={academicState.curriculumStatus}
          sinifDuzeyi={profile.sinifDuzeyi}
          hedefSinav={profile.hedefSinav}
          onUpdateStatus={onUpdateCurriculumStatus}
          onAddTopicBlock={onAddTopicBlock}
        />
      )}
    </div>
  );
}
