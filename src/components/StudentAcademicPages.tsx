// src/components/StudentAcademicPages.tsx
// Öğrenci panelindeki ayrı sayfalar: /denemeler (Deneme & Net) ve /tekrar (Yanlış Kutusu & Müfredat).

import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  CheckSquare,
  Compass,
  FileDown,
  FileText,
  Flame,
  Gauge,
  HeartPulse,
  Layers,
  PenTool,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Video,
} from 'lucide-react';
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
  type ExamCategoryTab,
  type ReviewCategoryTab,
} from '../utils/uiSimplify';
import {
  CurriculumProgressSection,
  MistakeBoxSection,
  TrialExamsSection,
} from './AcademicToolkitViews';
import { CollapsibleToolCard } from './CollapsibleToolCard';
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
  const [examsTab, setExamsTab] = useState<ExamCategoryTab>('records');

  const defaultType: TrialExamType = profile.hedefSinav.toUpperCase().includes('LGS')
    ? 'LGS'
    : profile.hedefSinav.toUpperCase().includes('AYT') &&
        !profile.hedefSinav.toUpperCase().includes('TYT')
      ? 'AYT'
      : 'TYT';

  const latestExam = academicState.trialExams[0];
  const latestNetSummary = latestExam
    ? `Son deneme: ${latestExam.sinavAdi} · ${latestExam.toplamNet.toFixed(1)} net`
    : 'Henüz deneme kaydı yok — ilk denemeni ekle';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Deneme &amp; Net
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Deneme &amp; Sınav Stratejisi
          </h1>
        </div>
        <GlassSegmentedControl<ExamCategoryTab>
          ariaLabel="Deneme ve sınav kategorileri"
          roleMode="tablist"
          layout="wrap"
          value={examsTab}
          onChange={setExamsTab}
          className="self-start"
          options={[
            { id: 'records', label: `Net & Kayıtlar (${academicState.trialExams.length})` },
            { id: 'strategy', label: 'Sıralama & Strateji' },
            { id: 'optical', label: 'Optik & Sınav Provası' },
            { id: 'stress', label: 'Stres & Biyoritim' },
            { id: 'target', label: 'Puan & Tercih' },
          ]}
        />
      </div>

      <GlassPanelTransition key={`exams-${examsTab}`}>
        {examsTab === 'records' ? (
          <div className="space-y-4">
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
            <CollapsibleToolCard
              title="Deneme Sonrası Telafi Planı"
              summary={latestNetSummary}
              badge="Otomatik Plan"
              icon={<Sparkles className="h-4 w-4" />}
            >
              <ExamRemedialPlanCard
                exams={academicState.trialExams}
                existingBlocks={existingBlocks}
                onApplyRemedialPlan={onApplyRemedialPlan}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Karneden Hızlı Optik / PDF Tarayıcı"
              summary="Deneme karnesi fotoğrafı veya metninden netleri otomatik içeri aktar."
              icon={<ScanLine className="h-4 w-4" />}
            >
              <ExamResultCardScannerCard
                defaultExamType={defaultType}
                onImportToExams={onAddTrialExam}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Çalışma Verimi Analizi (Net / Saat)"
              summary={`${sessions.length} odak oturumu ile ders başına harcanan saat-net verimini gör.`}
              icon={<BarChart3 className="h-4 w-4" />}
            >
              <StudyEfficiencyNetPerHourCard
                blocks={existingBlocks}
                sessions={sessions}
                exams={academicState.trialExams}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Hata Kaçak Trendi"
              summary={`${academicState.mistakeCards.length} yanlış kartı üzerinden dikkat/bilgi kaçağı dağılımı.`}
              icon={<Activity className="h-4 w-4" />}
            >
              <MistakeLeakTrendCard cards={academicState.mistakeCards} />
            </CollapsibleToolCard>
          </div>
        ) : examsTab === 'strategy' ? (
          <div className="space-y-4">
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
            <CollapsibleToolCard
              title="Turlama Tekniği & İnatçı Soru Maliyeti"
              summary="Takıldığın soruları geçerek kazanabileceğin ekstra neti simüle et."
              badge="Süre Kazan"
              icon={<Compass className="h-4 w-4" />}
            >
              <TouringStrategySimulatorCard
                exams={academicState.trialExams}
                targetExam={profile.hedefSinav}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Konu ROI Öncelik Haritası"
              summary="En hızlı net artışı getirecek eksik konuları tek tıkla programa ekle."
              icon={<TrendingUp className="h-4 w-4" />}
            >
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
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Sınav Çözüm Sırası Stratejisi"
              summary="Dersler arası geçiş sıranı deneme sonuçlarına göre kıyasla."
              icon={<Layers className="h-4 w-4" />}
            >
              <SolutionOrderStrategyCard exams={academicState.trialExams} />
            </CollapsibleToolCard>
          </div>
        ) : examsTab === 'optical' ? (
          <div className="space-y-4">
            <OpticalExamPanel
              userUid={profile.uid}
              defaultExamType={defaultType}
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
            <CollapsibleToolCard
              title="Gerçek Zamanlı Tam Sınav Simülatörü"
              summary="TYT/AYT/LGS gerçek sınav süresi ve bölüm geçişleriyle prova yap."
              icon={<Timer className="h-4 w-4" />}
            >
              <RealTimeFullExamSimulatorCard
                defaultExam={profile.hedefSinav}
                onFinished={async ({ examType, elapsedMinutes, label }) => {
                  await onBoostSubjectBlock(`${examType} Genel`, {
                    konuNotu: `${label} (${elapsedMinutes} dk simülasyon)`,
                    sureDk: Math.max(15, Math.min(240, elapsedMinutes)),
                  });
                }}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Soru Hızı & Tur Kronometresi"
              summary="Soru başı saniyeni ölç ve yavaşladığın turları yakala."
              icon={<Gauge className="h-4 w-4" />}
            >
              <QuestionPaceTimerCard userUid={profile.uid} />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Ders Bazlı Süre Planlayıcı"
              summary="Sınavdaki toplam dakikayı derslere dengeli dağıt."
              icon={<CheckSquare className="h-4 w-4" />}
            >
              <ExamPacingPlannerCard userUid={profile.uid} examType={profile.hedefSinav} />
            </CollapsibleToolCard>
          </div>
        ) : examsTab === 'stress' ? (
          <div className="space-y-4">
            <ExamHallStressImmunityCard />
            <CollapsibleToolCard
              title="2 Dakikalık Sınav Kaygısı Freni (4-7-8 Nefes)"
              summary="Sınav öncesi veya heyecan yükseldiğinde nabzı sakinleştiren rehberli nefes."
              icon={<HeartPulse className="h-4 w-4" />}
            >
              <ExamAnxietyBrakeCard />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Sınav Sabahı Biyoritim Planı"
              summary={`${profile.hedefSinav} sabahı uyku, kahvaltı ve zihin ısınma rutini.`}
              icon={<Flame className="h-4 w-4" />}
            >
              <ExamMorningBioPlanCard targetExam={profile.hedefSinav} />
            </CollapsibleToolCard>
          </div>
        ) : (
          <div className="space-y-4">
            <TargetScoreRoadmapCard
              targetExam={profile.hedefSinav}
              hedefNet={academicState.hedefNet ?? null}
              exams={academicState.trialExams}
            />
            <CollapsibleToolCard
              title="OBP & Yerleştirme Puanı Hesaplayıcı"
              summary="Diploma notunun yerleştirme puanına ve sıralamaya etkisini hesapla."
              icon={<Calculator className="h-4 w-4" />}
            >
              <ObpPlacementCalculatorCard
                userUid={profile.uid}
                targetExam={profile.hedefSinav}
                exams={academicState.trialExams}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Bölüm & Tercih Simülatörü"
              summary="Hedef üniversite/lise taban puanlarıyla mevcut netlerini karşılaştır."
              icon={<Target className="h-4 w-4" />}
            >
              <PreferenceSimulatorCard userUid={profile.uid} targetExam={profile.hedefSinav} />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Sınav Öncesi Tuzak Kontrol Listesi"
              summary={`${academicState.mistakeCards.length} yanlış kartından derlenen son bakış uyarıları.`}
              icon={<ShieldAlert className="h-4 w-4" />}
            >
              <PreExamTrapChecklistCard cards={academicState.mistakeCards} />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Çevrimdışı Çalışma & Deneme Paketi"
              summary="İnternetsiz ortamda yazdırmak/çözmek için kişisel özet paketi oluştur."
              icon={<FileDown className="h-4 w-4" />}
            >
              <OfflineStudyPackCard
                userUid={profile.uid}
                studentName={profile.adSoyad}
                targetExam={profile.hedefSinav}
                blocks={existingBlocks}
                exams={academicState.trialExams}
                mistakeCards={academicState.mistakeCards}
              />
            </CollapsibleToolCard>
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
  initialSubTab?: ReviewCategoryTab;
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
  const [subTab, setSubTab] = useState<ReviewCategoryTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const dueMistakesCount = academicState.mistakeCards.filter((c) => isMistakeReviewDue(c)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {profile.adSoyad} · {profile.sinifDuzeyi} · {profile.hedefSinav} · Tekrar &amp; Müfredat
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Yanlış Kutusu, Anlatım &amp; Müfredat
          </h1>
        </div>

        <GlassSegmentedControl<ReviewCategoryTab>
          ariaLabel="Tekrar ve müfredat kategorileri"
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
            { id: 'feynman', label: 'Aktif Tekrar & Anlatım' },
            { id: 'curriculum', label: 'Müfredat' },
            { id: 'flashcards', label: 'Flashcard' },
            { id: 'books', label: 'Kaynaklar' },
            { id: 'notes', label: 'Formül Kağıdı' },
          ]}
        />
      </div>

      <GlassPanelTransition key={`review-${subTab}`}>
        {subTab === 'mistakes' ? (
          <div className="space-y-4">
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
            <CollapsibleToolCard
              title='Tekrar Karalama Alanı & "Çözümü Gizle"'
              summary={`${academicState.mistakeCards.length} kartta çözümü gizleyip el yazısıyla yeniden dene.`}
              icon={<PenTool className="h-4 w-4" />}
            >
              <MistakeScratchpadCard
                cards={academicState.mistakeCards}
                onReviewSM2={onReviewMistakeSM2}
                onAdvanceStage={onAdvanceMistakeCard}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Kişisel Yanlış Kitapçığı (PDF / Yazdır)"
              summary="Yanlış kartlarını sınava yakın tekrar etmek için kitapçık olarak dışa aktar."
              icon={<FileText className="h-4 w-4" />}
            >
              <MistakeBookletExportCard
                studentName={profile.adSoyad}
                targetExam={profile.hedefSinav}
                cards={academicState.mistakeCards}
              />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Hata Kaçak Trendi & Tuzak Kontrolü"
              summary="En sık tekrarlanan hata türlerini ve sınav öncesi uyarıları gör."
              icon={<ShieldAlert className="h-4 w-4" />}
            >
              <div className="space-y-4">
                <MistakeLeakTrendCard cards={academicState.mistakeCards} />
                <PreExamTrapChecklistCard cards={academicState.mistakeCards} />
              </div>
            </CollapsibleToolCard>
          </div>
        ) : subTab === 'feynman' ? (
          <div className="space-y-4">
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
            <CollapsibleToolCard
              title="Konu Soğuma & Unutma Radarı"
              summary="Uzun süredir tekrar etmediğin konuları soğumadan 20 dk tazelik bloğuyla yakala."
              badge="Aktif Hafıza"
              icon={<Flame className="h-4 w-4" />}
              defaultOpen
            >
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
            </CollapsibleToolCard>
          </div>
        ) : subTab === 'curriculum' ? (
          <div className="space-y-4">
            <CurriculumProgressSection
              statusMap={academicState.curriculumStatus}
              sinifDuzeyi={profile.sinifDuzeyi}
              hedefSinav={profile.hedefSinav}
              onUpdateStatus={onUpdateCurriculumStatus}
              onAddTopicBlock={onAddTopicBlock}
            />
            <CollapsibleToolCard
              title="Konu Önkoşul Zinciri"
              summary="Bir konuyu çalışmadan önce eksik kalan temel konuları gör ve sıraya al."
              icon={<Layers className="h-4 w-4" />}
            >
              <TopicPrerequisitesCard
                curriculumStatus={academicState.curriculumStatus}
                onAddTopicBlock={onAddTopicBlock}
              />
            </CollapsibleToolCard>
          </div>
        ) : subTab === 'flashcards' ? (
          <FlashcardsPanel
            userUid={profile.uid}
            mistakeCards={academicState.mistakeCards}
            curriculumStatus={academicState.curriculumStatus}
          />
        ) : subTab === 'books' ? (
          <div className="space-y-4">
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
            <CollapsibleToolCard
              title="Okul Yazılı Notları Takibi"
              summary="Okul notlarınla OBP katkını takip et."
              icon={<BookOpen className="h-4 w-4" />}
            >
              <SchoolGradesTrackerCard userUid={profile.uid} />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Paragraf Hızlı Okuma Antrenörü"
              summary="Okuma hızını (kelime/dk) ölç ve odak süresini kısalt."
              icon={<Gauge className="h-4 w-4" />}
            >
              <ReadingSpeedTrainerCard userUid={profile.uid} />
            </CollapsibleToolCard>
            <CollapsibleToolCard
              title="Video Ders & Oynatma Listesi Notları"
              summary="Kayıtlı video konu linklerini ve izleme durumunu düzenle."
              icon={<Video className="h-4 w-4" />}
            >
              <VideoResourcesPanel userUid={profile.uid} />
            </CollapsibleToolCard>
          </div>
        ) : (
          <div className="space-y-4">
            <FormulaSheetPanel
              userUid={profile.uid}
              studentName={profile.adSoyad}
              mistakeCards={academicState.mistakeCards}
            />
            <CollapsibleToolCard
              title="Kavram Haritası & Zihin Şeması"
              summary="Konular arası bağlantıları görsel düğümlerle çiz ve kaydet."
              icon={<Layers className="h-4 w-4" />}
            >
              <ConceptMapCanvasCard userUid={profile.uid} />
            </CollapsibleToolCard>
          </div>
        )}
      </GlassPanelTransition>
    </div>
  );
}
