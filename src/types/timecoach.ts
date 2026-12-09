// src/types/timecoach.ts
// TimeCoach AI frontend ve backend arasında paylaşılan veri tipleri.

export type UserRole = 'ogrenci' | 'veli' | 'ogretmen';
export type AiProviderName = 'nvidia' | 'gemini' | 'groq' | 'evren';
export type FocusSoundType = 'sessiz' | 'yagmur' | 'kafe' | 'sinav_ortami';
export type ParentApprovalStatus = 'bekliyor' | 'onaylandi' | 'reddedildi' | 'onay_gerekmiyor';
export type BlockStatus = 'bekliyor' | 'tamamlandi' | 'atlandi';
export type BlockSource = 'kural_motoru' | 'ai_oneri' | 'manuel';
export type CoachTrigger = 'pasif_gun' | 'basari' | 'dusuk_odak' | 'program_optimizasyon';
export type CoachFeedback = 'kabul_etti' | 'ertele' | 'begenmedi';

export interface SubjectPreference {
  dersAdi: string;
  haftalikSaatHedefi: number;
  oncelik: 'yuksek' | 'orta' | 'normal';
}

export interface WeeklyAvailability {
  musaitGunler: number[]; // 0 = Pazartesi, 6 = Pazar
  baslangicSaati: string; // "HH:mm"
  bitisSaati: string; // "HH:mm"
  dersler: SubjectPreference[];
  dikkatDagiticiSiteler: string[];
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
  haftalikMusaitlik: WeeklyAvailability | null;
}

export interface ApiConnectionInfo {
  baglantiId: number;
  saglayici: AiProviderName;
  seciliModel: string | null;
  maskeliAnahtar: string; // Yalnızca son 4 karakter (örn. "••••a9f2")
  aktifMi: boolean;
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
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  markCompleted: boolean;
  durum: 'bekliyor' | 'onaylandi' | 'reddedildi';
  veliNotu: string | null;
  createdAt: string;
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
  haftalikBloklar: Array<{
    blockId: number;
    dersAdi: string;
    baslangicZamani: string;
    sureDk: number;
    durum: BlockStatus;
  }>;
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
}

export interface FocusSession {
  sessionId: number;
  blockId: number;
  userId: number;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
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
  mySubmission?: ClassAssignmentSubmission | null;
  submissions?: ClassAssignmentSubmission[];
}

export interface ClassGroupSummary {
  grupId: number;
  ogretmenUserId: number;
  ogretmenAdSoyad: string;
  grupAdi: string;
  davetKodu: string;
  uyeSayisi: number;
  createdAt: string;
  assignments: ClassAssignment[];
}
