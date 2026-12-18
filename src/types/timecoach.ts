// src/types/timecoach.ts
// TimeCoach AI frontend ve backend arasında paylaşılan veri tipleri.

export type UserRole = 'ogrenci' | 'veli' | 'ogretmen';
export type ThemeMode = 'light' | 'dark' | 'oled';
export type AiProviderName = 'nvidia' | 'gemini' | 'groq' | 'evren';
export type FocusSoundType = 'sessiz' | 'yagmur' | 'kafe' | 'sinav_ortami';
export type ParentApprovalStatus = 'bekliyor' | 'onaylandi' | 'reddedildi' | 'onay_gerekmiyor';
export type BlockStatus = 'bekliyor' | 'tamamlandi' | 'atlandi' | 'kurtarildi';
export type BlockSource = 'kural_motoru' | 'ai_oneri' | 'manuel' | 'ogretmen';
export type CoachTrigger = 'pasif_gun' | 'basari' | 'dusuk_odak' | 'program_optimizasyon';
export type CoachFeedback = 'kabul_etti' | 'ertele' | 'begenmedi';

export interface SubjectPreference {
  dersAdi: string;
  haftalikSaatHedefi: number;
  oncelik: 'yuksek' | 'orta' | 'normal';
}

export type PeakEnergySlot = 'sabah' | 'ogle' | 'aksam' | 'ozel';

export type RecurringFixedCategory = 'okul' | 'dershane' | 'etut' | 'diger';

export interface RecurringFixedSlot {
  id: string;
  label: string;
  days: number[]; // 0 = Pazartesi .. 6 = Pazar
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  category: RecurringFixedCategory;
}

export interface WeeklyAvailability {
  musaitGunler: number[]; // 0 = Pazartesi, 6 = Pazar
  baslangicSaati: string; // "HH:mm"
  bitisSaati: string; // "HH:mm"
  dersler: SubjectPreference[];
  dikkatDagiticiSiteler: string[];
  peakEnergySlot?: PeakEnergySlot;
  peakStartHour?: number;
  peakEndHour?: number;
  sabitBloklar?: RecurringFixedSlot[];
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  adSoyad: string;
  rol: UserRole;
  telefon?: string | null;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  oturumSuresiDk: number;
  molaSuresiDk: number;
  odakSesiTercihi: FocusSoundType;
  abonelikTipi: string;
  kvkkOnayTarihi?: string | null;
  haftalikMusaitlik: WeeklyAvailability | null;
  themeMode?: ThemeMode;
  xpTotal?: number;
  requireParentFocusApproval?: boolean;
}

export interface ApiConnectionInfo {
  baglantiId: number;
  saglayici: AiProviderName;
  seciliModel: string | null;
  maskeliAnahtar: string; // Yalnızca son 4 karakter (örn. "••••a9f2") veya "Sunucu"
  aktifMi: boolean;
  useServerKey?: boolean;
  requiresReconnect?: boolean;
}

export type ModelTier = 'recommended' | 'balanced' | 'fast';

export interface AiModelOption {
  id: string;
  label: string;
  tier: ModelTier;
  tierLabel: string;
  recommended?: boolean;
  supportsVision?: boolean;
  supportsPdf?: boolean;
}

export interface LiveModelOption {
  id: string;
  label: string;
  mode: 'gemma_voice' | 'gemini_live';
  description: string;
  recommended?: boolean;
}

export interface AiProviderGuide {
  id: AiProviderName;
  name: string;
  portalUrl: string;
  keyHint: string;
  setupSteps: string[];
  whereToFindKey: string;
  ageOrAuthWarning?: string;
  supportsVision: boolean;
  supportsPdf: boolean;
  defaultModel: string;
  models: AiModelOption[];
}

export interface PresetMessage {
  mesajId: number;
  baslik: string;
  cevapMetni: string;
  kategori: 'motivasyon' | 'program' | 'kaygi' | 'odak' | 'sinav_strateji';
}

export interface ParentLinkInvite {
  baglantiId: number;
  davetKodu: string;
  kodSonGecerlilik: string;
  onayDurumu: 'bekliyor' | 'onaylandi';
}

export interface FocusApprovalRequest {
  istekId: number;
  ogrenciUserId: number;
  ogrenciAdSoyad?: string;
  blockId: number;
  dersAdi?: string;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  molaVerilenDk?: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  markCompleted: boolean;
  durum: 'bekliyor' | 'onaylandi' | 'reddedildi' | 'zaman_asimi';
  veliNotu: string | null;
  createdAt: string;
  yanitlanmaZamani?: string | null;
}

export interface ParentDailyFocusPoint {
  dateKey: string;
  label: string;
  plannedMinutes: number;
  actualMinutes: number;
  targetMinutes: number;
}

export interface ParentGoalContract {
  sozlesmeId?: number;
  ogrenciUserId: number;
  veliUserId?: number | null;
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  ogrenciNotu: string;
  veliNotu: string;
  ogrenciOnayi: boolean;
  veliOnayi: boolean;
  odulHedefi?: string | null;
  odulTeslimEdildi?: boolean;
  odulTeslimTarihi?: string | null;
  updatedAt: string;
}

export interface ParentRecoveryProposal {
  id: string;
  ogrenciUserId: number;
  missedCount: number;
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  roiNetPerHour: number;
  summaryText: string;
}

export interface ParentUpcomingExamItem {
  id: string;
  baslik: string;
  dersAdi: string;
  tarih: string;
  tur: ExamCalendarEvent['tur'];
  daysLeft: number;
  hazirlikBlokSayisi: number;
}

export interface ParentMistakePatternSummary {
  toplamKart: number;
  tekrariGelenKart: number;
  pekistirilenKart: number;
  baskinNeden: MistakeReason | null;
  baskinNedenEtiketi: string | null;
  baskinYuzde: number;
  enCokHataDersi: string | null;
  veliDestekOnerisi: string;
}

export interface ParentStudentSummary {
  baglantiId: number;
  ogrenciUserId: number;
  adSoyad: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  tamamlananOturumSayisi: number;
  kacirilanOturumSayisi: number;
  bekleyenBlokSayisi: number;
  toplamOdakDakika: number;
  haftalikHedefDk?: number;
  haftalikHedefTamamlanmaYuzdesi?: number;
  toplamDikkatUyarisi?: number;
  dikkatTrendi?: 'iyilesiyor' | 'stabil' | 'artiyor';
  dikkatRontgeniOzeti?: string | null;
  onerilenTelafiPlani?: ParentRecoveryProposal | null;
  yaklasanSinavlar?: ParentUpcomingExamItem[];
  hataPaternOzeti?: ParentMistakePatternSummary | null;
  sonDenemeOzeti?: {
    sinavAdi: string;
    sinavTipi: TrialExamType;
    tarih: string;
    toplamNet: number;
    zayifDers: string | null;
    hedefNet?: number | null;
  } | null;
  sinifDuyuruOzetleri?: Array<{
    baslik: string;
    icerik: string;
    oncelik: string;
    createdAt: string;
  }>;
  goalContract?: ParentGoalContract | null;
  gunlukOdakTrendi?: ParentDailyFocusPoint[];
  mufredatOzeti?: CurriculumProgressSummary | null;
  autonomyLevel?: ParentAutonomyLevel;
  familyBusyWindows?: FamilyBusyWindow[];
  restDayState?: RestDayFreezeState | null;
  recentReflections?: FocusSelfReflection[];
  celebratedMilestoneIds?: string[];
  distractionEvents?: DistractionTelemetryEvent[];
  quietSignals?: StudentQuietSignal[];
  haftalikBloklar: Array<{
    blockId: number;
    dersAdi: string;
    baslangicZamani: string;
    sureDk: number;
    gerceklesenSureDk?: number | null;
    durum: BlockStatus;
  }>;
}

export interface CurriculumSubjectProgress {
  dersAdi: string;
  toplamKonu: number;
  tamamlananKonu: number;
  calisilanKonu: number;
  tekrarGerekliKonu: number;
  yuzde: number;
}

export interface CurriculumProgressSummary {
  trackLabel: string;
  toplamKonu: number;
  tamamlananKonu: number;
  calisilanKonu: number;
  tekrarGerekliKonu: number;
  genelYuzde: number;
  dersBazli: CurriculumSubjectProgress[];
  sonKonular: Array<{
    id: string;
    dersAdi: string;
    konu: string;
    durum: CurriculumTopicStatus;
  }>;
}

export interface ParentTeacherMessage {
  mesajId: number;
  gonderenRol: 'veli' | 'ogretmen';
  gonderenAdSoyad: string;
  ogrenciUserId?: number | null;
  ogrenciAdSoyad?: string | null;
  baslik?: string | null;
  icerik: string;
  createdAt: string;
}

export interface TeacherStudentDetail {
  ogrenciUserId: number;
  adSoyad: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  toplamOdakDakika: number;
  tamamlananBlokSayisi: number;
  bekleyenBlokSayisi: number;
  haftalikBloklar: Array<{
    blockId: number;
    dersAdi: string;
    konuNotu: string | null;
    baslangicZamani: string;
    sureDk: number;
    durum: BlockStatus;
    kaynak: BlockSource;
  }>;
  sonDenemeOzeti?: ParentStudentSummary['sonDenemeOzeti'];
  yanlisKutusuOzeti?: {
    toplamKart: number;
    tekrariGelenKart: number;
    pekistirilenKart: number;
    sonKartlar: Array<{
      id: string;
      dersAdi: string;
      konu: string;
      stage: number;
      nextReviewDate: string;
    }>;
  } | null;
  mufredatOzeti?: CurriculumProgressSummary | null;
  dikkatRontgeniOzeti?: string | null;
}

export interface TeacherPilotStats {
  toplamOgrenci: number;
  toplamTamamlananOturum: number;
  ortalamaTamamlanmaOrani: number;
  ortalamaHaftalikOdakDk: number;
  ortalamaDikkatUyarisi: number;
  dersDagilimi: Array<{
    dersAdi: string;
    blokSayisi: number;
    tamamlananSayisi: number;
  }>;
  sinifBazliIstatistikler?: Record<number, Omit<TeacherPilotStats, 'sinifBazliIstatistikler'>>;
}

export interface StudyBlock {
  blockId: number;
  userId: number;
  dersAdi: string;
  konuNotu: string | null;
  baslangicZamani: string; // ISO string
  sureDk: number;
  molaDk: number;
  durum: BlockStatus;
  kaynak: BlockSource;
  rescheduledFromId?: number | null;
  compressionRatio?: number;
  isRescueBlock?: boolean;
}

export interface FocusSession {
  sessionId: number;
  blockId: number;
  userId: number;
  dersAdi?: string | null;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  molaVerilenDk?: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  veliOnayDurumu: ParentApprovalStatus;
  baslangicZamani: string;
  bitisZamani: string;
}

export interface CoachLog {
  logId: number;
  userId: number;
  tetikleyiciDurum: CoachTrigger;
  uretilenMesaj: string;
  onerilenSureDk: number | null;
  onerilenDers: string | null;
  kullaniciTepkisi: CoachFeedback | null;
  olusturulmaZamani: string;
}

export interface WeeklyAnalysis {
  totalPlannedBlocks: number;
  completedBlocksCount: number;
  completionRate: number;
  totalFocusedMinutes: number;
  totalSessions: number;
  totalDistractionWarnings: number;
  yesterdaySessionsCount: number;
  yesterdayPlannedCount: number;
  inactiveYesterday: boolean;
  trigger: CoachTrigger;
  recommendedDurationDk: number;
  recommendedSubject: string;
  dailyBreakdown: Array<{
    dateKey: string;
    label: string;
    focusedMinutes: number;
    sessionsCount: number;
  }>;
}

export type ScheduleOperation =
  | {
      type: 'lighten_day';
      dayIndex: number; // 0 = Pazartesi ... 6 = Pazar
      targetDurationDk?: number;
      maxBlocks?: number;
    }
  | {
      type: 'move_subject_time';
      dersAdi: string;
      hour: number; // 0-23
      minute?: number;
    }
  | {
      type: 'add_block';
      dersAdi: string;
      dayOffsetFromToday?: number;
      hour?: number;
      sureDk?: number;
      konuNotu?: string;
    }
  | {
      type: 'update_subject_duration';
      dersAdi: string;
      sureDk: number;
    };

export interface GuideMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  appliedSummary?: string;
  timestamp: string;
}

export interface FocusRoomMember {
  id: number;
  odaId: number;
  userId: number;
  adSoyad: string;
  rol: 'kurucu' | 'uye';
  onayDurumu: 'bekliyor' | 'onaylandi' | 'engellendi';
  susturulduMu: boolean;
}

export interface FocusRoomMessage {
  mesajId: number;
  odaId: number;
  userId: number | null;
  gonderenTipi: 'kullanici' | 'ai' | 'sistem';
  gonderenAd: string;
  icerik: string;
  createdAt: string;
}

export interface RoomTimerState {
  odaId: number;
  status: 'idle' | 'running' | 'paused';
  phase: 'odak' | 'mola';
  focusMinutes: number;
  breakMinutes: number;
  remainingSecondsOnPause: number;
  phaseEndsAt: string | null;
  startedByName: string | null;
  activeParticipantCount: number;
  updatedAt: string;
}

export interface FocusRoomDetail {
  odaId: number;
  kurucuUserId: number;
  odaAdi: string;
  davetKodu: string;
  durum: 'aktif' | 'kapali';
  createdAt: string;
  myRole: 'kurucu' | 'uye' | null;
  myStatus: 'bekliyor' | 'onaylandi' | 'engellendi' | null;
  members: FocusRoomMember[];
  messages: FocusRoomMessage[];
  timer?: RoomTimerState | null;
}

export interface ClassAnnouncement {
  duyuruId: number;
  grupId: number;
  yazarAdSoyad: string;
  baslik: string;
  icerik: string;
  oncelik: 'normal' | 'sinav_hatirlatma';
  pinned: boolean;
  createdAt: string;
}

export interface StructuredQuizPayload {
  kind: 'exit_ticket' | 'remedial' | 'custom_quiz';
  subject: string;
  topicId?: string;
  topicName: string;
  studyGuide?: string;
  estimatedMinutes?: number;
  questions: ProofQuizQuestionItem[];
}

export interface InteractiveQuizAttempt {
  selectedAnswers: number[];
  correctCount: number;
  totalQuestions: number;
  scorePct: number;
  completedAt: string;
}

export interface ClassAssignmentSubmission {
  cevapId: number;
  odevId: number;
  ogrenciUserId: number;
  ogrenciAdSoyad: string;
  cevapMetni: string | null;
  cevapDosyaUrl: string | null;
  cevapDosyaAdi: string | null;
  notPuan: string | null;
  ogretmenGeriBildirimi: string | null;
  createdAt: string;
  quizAttempt?: InteractiveQuizAttempt | null;
}

export interface ClassAssignment {
  odevId: number;
  grupId: number;
  baslik: string;
  aciklama: string | null;
  dosyaUrl: string | null;
  dosyaAdi: string | null;
  sonTarih: string | null;
  createdAt: string;
  structuredQuiz?: StructuredQuizPayload | null;
  mySubmission?: ClassAssignmentSubmission | null;
  submissions?: ClassAssignmentSubmission[];
}

export interface ClassGroupMember {
  userId: number;
  adSoyad: string;
  joinedAt?: string;
}

export interface ClassGroupSummary {
  grupId: number;
  ogretmenUserId: number;
  ogretmenAdSoyad: string;
  grupAdi: string;
  davetKodu: string;
  uyeSayisi: number;
  uyeler?: ClassGroupMember[];
  createdAt: string;
  assignments: ClassAssignment[];
  announcements?: ClassAnnouncement[];
}

export interface AssignmentAiReviewResult {
  odevId: number;
  baslik: string;
  genelOzet: string;
  zayifKonular: Array<{
    konu: string;
    frekans: number;
    oneri: string;
  }>;
  onerilenGeriBildirimler: Array<{
    cevapId: number;
    ogrenciAdSoyad: string;
    onerilenPuan: string;
    taslakGeriBildirim: string;
  }>;
  source: 'ai' | 'heuristic';
  modelUsed?: string;
}

export type TrialExamType = 'TYT' | 'AYT' | 'LGS' | 'Okul Denemesi';

export interface TrialExamSubjectScore {
  dersAdi: string;
  dogru: number;
  yanlis: number;
  bos: number;
  net: number;
}

export interface TrialExamRecord {
  id: string;
  sinavAdi: string;
  sinavTipi: TrialExamType;
  tarih: string; // YYYY-MM-DD
  dersSonuclari: TrialExamSubjectScore[];
  toplamNet: number;
  createdAt: string;
  isBranchExam?: boolean;
  branchSubject?: string | null;
  durationMin?: number | null;
  totalQuestions?: number | null;
  cozumSirasi?: string[];
}

export type MistakeReason =
  | 'bilgi_eksigi'
  | 'dikkat_hatasi'
  | 'zaman_yonetimi'
  | 'yorum_hatasi';

export type MistakeDifficulty = 'kolay' | 'orta' | 'zor';

export interface MistakeCard {
  id: string;
  dersAdi: string;
  konu: string;
  hataNedeni: MistakeReason;
  zorlukSeviyesi?: MistakeDifficulty;
  ipucu?: string | null;
  notMetni: string;
  gorselUrl?: string | null;
  stage: 0 | 1 | 2 | 3; // 0: 3 gün, 1: 7 gün, 2: 21 gün, 3: Pekiştirildi
  nextReviewDate: string; // YYYY-MM-DD
  createdAt: string;
  lastReviewedAt?: string | null;
  curriculumTopicId?: string | null;
  solutionSteps?: string[];
  ocrText?: string | null;
  twinQuestion?: TwinQuestionItem | null;
  easeFactor?: number;
  intervalDays?: number;
  repetitionCount?: number;
}

export interface MiniQuizQuestion {
  id: string;
  soru: string;
  secenekler: string[];
  dogruIndex: number;
  aciklama: string;
}

export interface MiniQuizResult {
  topic: string;
  dersAdi: string;
  questions: MiniQuizQuestion[];
  source: 'ai' | 'card_fallback';
  modelUsed?: string;
}

export type CurriculumTopicStatus =
  | 'baslanmadi'
  | 'calisiliyor'
  | 'tekrar_gerekli'
  | 'tamamlandi';

export interface ExamCalendarEvent {
  id: string;
  baslik: string;
  dersAdi: string;
  tarih: string; // YYYY-MM-DD
  tur: 'resmi_sinav' | 'okul_yazilisi' | 'deneme';
  not?: string;
  sourceFileUrl?: string | null;
}

export interface AcademicToolkitState {
  trialExams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  examEvents: ExamCalendarEvent[];
  hedefNet?: number | null;
  restDayState?: RestDayFreezeState | null;
  focusReflections?: FocusSelfReflection[];
  recurringFixedSlots?: RecurringFixedSlot[];
}

export interface SubjectRoiScore {
  dersAdi: string;
  konu: string;
  roiNetPerHour: number;
  priorityScore: number;
  missedCount: number;
  pendingMistakesCount: number;
  examGapScore: number;
  suggestedDurationDk: number;
  reason: string;
}

export interface AutopilotPlanSlot {
  id: string;
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
  roiNetPerHour: number;
  estimatedNetGain: number;
  reason: string;
}

export interface AutopilotPlanPreview {
  slots: AutopilotPlanSlot[];
  scores: SubjectRoiScore[];
  totalEstimatedNetGain: number;
  missedBlocksCount: number;
  dueMistakesCount: number;
  emptyReason?: string;
}

export interface TeacherMicroIntervention {
  id: string;
  grupId: number;
  grupAdi: string;
  dersAdi: string;
  konu: string;
  studentIds: number[];
  studentNames: string[];
  studentCount: number;
  recommendedDurationDk: number;
  suggestedTitle: string;
  reason: string;
}

export interface MistakeExtractionResult {
  dersAdi: string;
  konu: string;
  hataNedeni: MistakeReason;
  zorlukSeviyesi: MistakeDifficulty;
  ipucu: string;
  notMetni: string;
  matchedTopicId?: string | null;
  matchedTopicLabel?: string | null;
  source: 'ai' | 'heuristic';
  modelUsed?: string;
}

export interface FocusXraySubjectInsight {
  dersAdi: string;
  sessionsCount: number;
  avgFocusedMin: number;
  avgDropoffMin: number;
  totalWarnings: number;
  recommendedBlockDk: number;
  recommendedBreakDk: number;
  insightText: string;
}

export interface FocusXrayHourBucket {
  slotLabel: string;
  startHour: number;
  focusedMinutes: number;
  sessionsCount: number;
  warningCount: number;
  efficiencyScore: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface FocusXrayReport {
  unlocked: boolean;
  sessionsCount: number;
  minSessionsRequired: number;
  peakWindowLabel: string;
  peakEfficiencyScore: number;
  overallSummary: string;
  parentSummaryText: string;
  subjectInsights: FocusXraySubjectInsight[];
  hourBuckets: FocusXrayHourBucket[];
}

export interface ContractRewardProgress {
  targetDk: number;
  actualDk: number;
  remainingDk: number;
  pct: number;
  isGoalReached: boolean;
  odulHedefi: string;
  odulTeslimEdildi: boolean;
  odulTeslimTarihi: string | null;
  canParentDeliver: boolean;
}

export interface ParsedExamScheduleItem {
  id: string;
  subject: string;
  examTitle: string;
  date: string; // YYYY-MM-DD
  topics: string[];
  confidence: number;
  needsReview: boolean;
}

export interface RescuedBlockSuggestion {
  originalBlockId: number;
  dersAdi: string;
  konuNotu: string;
  originalStartIso: string;
  newStartIso: string;
  durationMin: number;
  compressionRatio: number;
  strategy: string;
  reason: string;
}

export interface MicroStartStep {
  step: number;
  action: string;
  seconds: number;
}

export interface ProofQuizQuestionItem {
  q: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface TwinQuestionItem {
  q: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface DistractionTelemetryEvent {
  id: string;
  sessionId: string;
  domain: string;
  durationSec: number;
  source: 'extension' | 'visibility_api' | 'manual';
  createdAt: string;
}

export interface WeeklyParentDigest {
  id: string;
  studentId: string | number;
  weekStart: string;
  consistencyScore: number;
  highlights: string[];
  energyNote: string;
  conversationStarter: string;
  createdAt: string;
}

export interface FamilyRewardItem {
  id: string;
  parentId: string | number;
  studentId: string | number;
  title: string;
  requiredXp: number;
  status: 'active' | 'claimed' | 'fulfilled';
  createdAt: string;
}

export interface ParentCheerBadge {
  id: string;
  parentId: string | number;
  studentId: string | number;
  badgeType: 'harika_gidiyorsun' | 'mola_zamani' | 'gurur_duydum';
  message: string;
  seenAt: string | null;
  createdAt: string;
}

export interface InstitutionMemberRecord {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'teacher' | 'student';
  className: string;
  avgNet: number;
  weeklyFocusMin: number;
  active: boolean;
}

export interface InstitutionOverview {
  id: string;
  name: string;
  seatLimit: number;
  usedSeats: number;
  members: InstitutionMemberRecord[];
  classSummaries: Array<{
    className: string;
    studentCount: number;
    teacherName: string;
    avgNet: number;
    avgFocusMin: number;
    completionPct: number;
  }>;
}

export interface MasteryHeatmapStudentRow {
  studentId: number;
  studentName: string;
  scoresByTopic: Record<string, { score: number; mistakeCount: number }>;
}

export interface MasteryHeatmapTopicCol {
  topicId: string;
  subject: string;
  topicName: string;
}

export interface RemedialPackagePayload {
  title: string;
  subject: string;
  topicId: string;
  topicName: string;
  studyGuide: string;
  studyDurationMin: number;
  questions: ProofQuizQuestionItem[];
  source: 'ai' | 'fallback';
  warning?: string;
}

export interface XpLeagueEntry {
  userId: string;
  fullName: string;
  weeklyXp: number;
  tier: 'Altın' | 'Gümüş' | 'Bronz';
  isCurrentUser?: boolean;
}

// Öğrenci #1: Empatik Dinlenme Günü / Seri Dondurma
export interface RestDayFreezeState {
  frozenDates: string[]; // YYYY-MM-DD
  weeklyQuota: number;
  lastActivatedDate: string | null;
  reason?: string | null;
}

// Öğrenci #2: Deneme–Müfredat–Program Köprüsü
export interface ExamCurriculumBridgeItem {
  topicId: string;
  dersAdi: string;
  konu: string;
  currentStatus: CurriculumTopicStatus;
  latestSubjectNet: number | null;
  recommendedDurationDk: number;
  priorityReason: string;
}

// Öğrenci #3: Odak Sonu 10 sn Öz-Değerlendirme
export type FocusReflectionRating = 'peki' | 'tekrar' | 'zorlandim';

export interface FocusSelfReflection {
  id: string;
  sessionId?: number | null;
  blockId?: number | null;
  dersAdi: string;
  konuNotu?: string | null;
  rating: FocusReflectionRating;
  note?: string | null;
  autoScheduledReview?: boolean;
  createdAt: string;
}

// Veli #4: Yargılamayan Veli İletişim Rehberi
export interface ParentCoachingCard {
  id: string;
  signalLabel: string;
  tone: 'emerald' | 'sky' | 'amber';
  sayThis: string;
  avoidThis: string;
  rationale: string;
  suggestedCheerText: string;
}

// Veli #5: Kademeli Özerklik / Güven Seviyesi Modu
export type ParentAutonomyLevel = 'rehberli' | 'dengeli' | 'ozgur';

// Veli #6: Çakışma Önleyici Aile Takvimi Penceresi
export interface FamilyBusyWindow {
  id: string;
  label: string;
  dayOfWeek: number | 'all'; // 0 = Pazartesi .. 6 = Pazar
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  createdAt: string;
}

export interface FamilyBusyConflict {
  blockId: number;
  dersAdi: string;
  baslangicZamani: string;
  windowId: string;
  windowLabel: string;
  windowRange: string;
}

// Veli #7: Kilometre Taşı Kutlamaları
export interface FamilyMilestoneItem {
  id: string;
  title: string;
  description: string;
  progressText: string;
  achieved: boolean;
  celebrated: boolean;
}

// Öğretmen #8: Çalışma Reçetesi Blok Taslağı
export interface StudyRecipeBlockDraft {
  dayOffset: number;
  time: string; // "HH:mm"
  dersAdi: string;
  konuNotu: string;
  sureDk: number;
}

// Öğretmen #9: Ödev / Blok Gerçekçilik Kalibrasyonu
export interface WorkloadCalibrationResult {
  level: 'uygun' | 'sinirda' | 'yuksek';
  weeklyCapacityDk: number;
  currentPlannedDk: number;
  projectedWeeklyDk: number;
  utilizationPct: number;
  avgFocusCompletionRatio: number;
  recommendedDurationDk: number;
  message: string;
}

// Öğretmen #10: Isı Haritasından 5 Dk Çıkış Testi (Exit Ticket)
export interface ExitTicketQuestion {
  q: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface ExitTicketPayload {
  title: string;
  subject: string;
  topicId: string;
  topicName: string;
  estimatedMinutes: number;
  questions: ExitTicketQuestion[];
  source: 'ai' | 'fallback';
  warning?: string;
}

// Öğretmen #11: Veli Görüşmesi 1 Sayfalık Özet Kartı
export interface ParentMeetingBrief {
  studentId: number;
  studentName: string;
  gradeAndExam: string;
  generatedDateLabel: string;
  weeklyFocusMin: number;
  weeklyTargetMin: number;
  completedBlocksCount: number;
  pendingBlocksCount: number;
  curriculumProgressPct: number;
  latestExamSummary: string;
  strengthNote: string;
  priorityFocusNote: string;
  mistakeTrendNote: string;
  homeSupportActions: string[];
  parentMessageDraft: string;
}

// Odak Öncesi Kişisel Hata İpucu
export interface PreFocusMistakeTip {
  subject: string;
  totalCards: number;
  dueCount: number;
  dominantReason: MistakeReason;
  dominantLabel: string;
  recentTopic: string;
  hintText: string;
}

// Soru Bazlı Çeldirici & Yanlış Dağılımı Analizi
export interface QuestionDistractorSummary {
  questionIndex: number;
  questionText: string;
  totalAttempts: number;
  wrongCount: number;
  wrongPct: number;
  topWrongOptionIndex: number | null;
  topWrongOptionLetter: string | null;
  topWrongOptionText: string | null;
  topWrongCount: number;
  topWrongPct: number;
  correctOptionLetter: string;
}

// Veli Saat & Ders Bazlı Dikkat Denge Analizi
export interface TimeOfDayDistractionBucket {
  key: 'sabah' | 'ogle' | 'aksam' | 'gece';
  label: string;
  rangeLabel: string;
  plannedCount: number;
  completedCount: number;
  focusMinutes: number;
  distractionEvents: number;
  completionPct: number;
}

export interface SubjectDistractionBalance {
  dersAdi: string;
  blocksCount: number;
  completedCount: number;
  focusMinutes: number;
  estimatedWarnings: number;
}

export interface TimeOfDayDistractionAnalysis {
  hasData: boolean;
  buckets: TimeOfDayDistractionBucket[];
  bySubject: SubjectDistractionBalance[];
  peakFocusBucketLabel: string | null;
  sensitiveBucketLabel: string | null;
  totalDistractionEvents: number;
  calmSummaryText: string;
}

// Amaç odaklı özellik tipleri (biyolojik ritim, Feynman, yumuşak gün, sessiz sinyal, portfolyo, akran ikilisi, kök neden radarı, çevrimdışı kuyruk)
export interface BiologicalRhythmSlot {
  startHour: number;
  label: string;
  sessionsCount: number;
  focusedMinutes: number;
  warningsCount: number;
  earlyStopCount: number;
  efficiencyScore: number;
}

export interface BiologicalRhythmCalibrationMove {
  blockId: number;
  dersAdi: string;
  konuNotu: string;
  fromIso: string;
  toIso: string;
  fromLabel: string;
  toLabel: string;
  reason: string;
}

export interface BiologicalRhythmProfile {
  unlocked: boolean;
  totalSessionsAnalyzed: number;
  peakWindowLabel: string;
  peakHours: number[];
  riskWindowLabel: string | null;
  riskHours: number[];
  slots: BiologicalRhythmSlot[];
  recommendedMoves: BiologicalRhythmCalibrationMove[];
  summaryText: string;
}

export interface FeynmanEvaluationResult {
  subject: string;
  topic: string;
  clarityScore: number;
  strengths: string;
  missingHint: string;
  encouragement: string;
  xpAwarded: number;
  source: 'ai' | 'heuristic';
  modelUsed?: string;
}

export interface SoftDayBlockUpdate {
  blockId: number;
  dersAdi: string;
  konuNotu: string;
  action: 'compressed' | 'shifted';
  oldStartIso: string;
  newStartIso: string;
  oldDurationMin: number;
  newDurationMin: number;
  reason: string;
}

export interface SoftDayPlanResult {
  dateKey: string;
  affectedCount: number;
  originalTotalMin: number;
  newTodayMin: number;
  shiftedOutMin: number;
  updates: SoftDayBlockUpdate[];
  summaryText: string;
}

export interface ExamCountdownCapsule {
  exam: ExamCalendarEvent;
  hoursRemaining: number;
  daysRemaining: number;
  isWithin48Hours: boolean;
  cards: MistakeCard[];
  recommendedDurationMin: number;
  suggestedTitle: string;
  checklistSummary: string;
}

export type StudentQuietSignalType =
  | 'yorgunum_masadayim'
  | 'sinava_odaklandim'
  | 'kisa_mola'
  | 'destek_lutfen';

export interface StudentQuietSignal {
  id: string;
  studentUserId: number;
  studentName: string;
  type: StudentQuietSignalType;
  label: string;
  note?: string | null;
  createdAt: string;
  parentAckText?: string | null;
  parentAckAt?: string | null;
}

export interface MonthlyPortfolioReport {
  rangeMonths: 1 | 3;
  rangeLabel: string;
  studentName: string;
  targetExam: string;
  totalFocusedMinutes: number;
  completedBlocks: number;
  plannedBlocks: number;
  consistencyPct: number;
  firstNet: number | null;
  latestNet: number | null;
  netDelta: number | null;
  totalMistakeCards: number;
  masteredMistakeCards: number;
  mistakeClosurePct: number;
  topSubject: string | null;
  narrativeHighlights: string[];
  generatedAt: string;
}

export interface SilentStudyPairRecommendation {
  id: string;
  grupId: number;
  grupAdi: string;
  dersAdi: string;
  konu: string;
  studentIds: number[];
  studentNames: string[];
  recommendedDurationMin: number;
  reason: string;
}

export interface SilentStudyPairRecord {
  id: string;
  grupId: number;
  grupAdi: string;
  dersAdi: string;
  konu: string;
  odaId?: number | null;
  odaAdi?: string;
  roomCode?: string | null;
  davetKodu?: string | null;
  studentIds: number[];
  studentNames: string[];
  recommendedDurationMin?: number;
  durationMin?: number;
  createdByName?: string;
  createdAt: string;
}

export interface MistakeRootCauseSubjectStat {
  dersAdi: string;
  totalCards: number;
  dueCards: number;
  counts: Record<MistakeReason, number>;
  dominantReason: MistakeReason;
  dominantReasonLabel: string;
  dominantPct: number;
  prescription: string;
  recommendedActionLabel: string;
  recommendedDurationMin: number;
}

export interface MistakeRootCauseRadar {
  totalCards: number;
  globalDominantReason: MistakeReason | null;
  globalDominantLabel: string;
  globalDominantPct: number;
  subjects: MistakeRootCauseSubjectStat[];
}

export type OfflineMutationKind =
  | 'complete_session'
  | 'add_mistake'
  | 'review_sm2'
  | 'focus_session_complete'
  | 'mistake_card_add'
  | 'mistake_card_review';

export interface OfflineSyncMutation {
  id: string;
  idempotencyKey: string;
  kind: OfflineMutationKind;
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  lastError: string | null;
}

