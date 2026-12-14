// src/utils/demoSeed.ts
// Hesap açmadan veya ?autostart=1 ile uçtan uca akışı test etmek için deterministik demo verisi.
// Öğrenci, Veli ve Öğretmen rollerinin her biri için örnek veri üretir.

import type {
  AcademicToolkitState,
  ClassGroupSummary,
  CoachLog,
  FocusApprovalRequest,
  FocusRoomDetail,
  FocusSession,
  GuideMessage,
  ParentGoalContract,
  ParentLinkInvite,
  ParentStudentSummary,
  StudyBlock,
  TeacherPilotStats,
  UserProfile,
  UserRole,
  WeeklyAvailability,
} from '../types/timecoach';
import { computeParentSummaryFromData } from './guide.ts';
import {
  buildDemoAcademicState,
  buildDemoClassAnnouncements,
  buildDemoRoomTimer,
} from './academicSeed.ts';
import { computeParentWeeklyMetrics, summarizeTrialExams } from './academicFeatures.ts';
import {
  computeTeacherStatsFromSessions,
  createDeterministicPilotCompletedSessions,
} from './metrics.ts';
import {
  buildParentBlocksWithActualDuration,
  buildParentDailyFocusTrend,
} from './phase3Features.ts';
import { buildParentAcademicSignals } from './coachingInsights.ts';

export const DEFAULT_AVAILABILITY: WeeklyAvailability = {
  musaitGunler: [0, 1, 2, 3, 4, 5],
  baslangicSaati: '16:30',
  bitisSaati: '21:00',
  dersler: [
    { dersAdi: 'Matematik', haftalikSaatHedefi: 6, oncelik: 'yuksek' },
    { dersAdi: 'Fizik', haftalikSaatHedefi: 4, oncelik: 'yuksek' },
    { dersAdi: 'Türkçe', haftalikSaatHedefi: 3, oncelik: 'orta' },
    { dersAdi: 'Kimya', haftalikSaatHedefi: 3, oncelik: 'normal' },
  ],
  dikkatDagiticiSiteler: ['instagram.com', 'tiktok.com', 'youtube.com', 'twitter.com', 'twitch.tv'],
};

export interface FullDemoStateSnapshot {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  coachLogs: CoachLog[];
  linkedStudents: ParentStudentSummary[];
  teacherStats: TeacherPilotStats;
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory: FocusApprovalRequest[];
  focusRooms: FocusRoomDetail[];
  classGroups: ClassGroupSummary[];
  academicState: AcademicToolkitState;
  parentInvite: ParentLinkInvite | null;
  approvedParents: Array<{
    baglantiId: number;
    veliAdSoyad: string;
    veliEmail: string;
    olusturulmaTarihi: string;
  }>;
  hasLinkedParent: boolean;
  goalContract: ParentGoalContract | null;
  guideMessages: GuideMessage[];
}

export function createDemoState(
  referenceDate: Date = new Date(),
  role: UserRole = 'ogrenci'
): {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  coachLogs: CoachLog[];
  linkedStudents: ParentStudentSummary[];
  teacherStats: TeacherPilotStats;
} {
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  const dayAt = (offsetDays: number, hour: number, minute: number): string => {
    const d = new Date(today);
    d.setDate(today.getDate() + offsetDays);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const roleProfileMap: Record<UserRole, { adSoyad: string; email: string }> = {
    ogrenci: { adSoyad: 'Deniz Yılmaz', email: 'deniz.yilmaz@ogrenci.edu.tr' },
    veli: { adSoyad: 'Selin Yılmaz (Veli)', email: 'selin.yilmaz@veli.example.tr' },
    ogretmen: { adSoyad: 'Ahmet Kaya (Öğretmen)', email: 'ahmet.kaya@ogretmen.edu.tr' },
  };

  const profile: UserProfile = {
    id: 1,
    uid: `demo-${role}-uid`,
    email: roleProfileMap[role].email,
    adSoyad: roleProfileMap[role].adSoyad,
    rol: role,
    telefon: null,
    sinifDuzeyi: '11. Sınıf',
    hedefSinav: 'YKS (TYT + AYT)',
    gunlukHedefDk: 150,
    oturumSuresiDk: 50,
    molaSuresiDk: 10,
    odakSesiTercihi: 'yagmur',
    abonelikTipi: 'standart',
    haftalikMusaitlik: DEFAULT_AVAILABILITY,
  };

  const blocks: StudyBlock[] = [
    {
      blockId: 101,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Trigonometri soru çözümü',
      baslangicZamani: dayAt(-3, 17, 0),
      sureDk: 50,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 102,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Vektörler ve bağıl hareket',
      baslangicZamani: dayAt(-3, 18, 0),
      sureDk: 50,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 103,
      userId: 1,
      dersAdi: 'Türkçe',
      konuNotu: 'Paragraf hız çalışması',
      baslangicZamani: dayAt(-2, 16, 30),
      sureDk: 50,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
    // Dün: 2 blok planlanmış ama hiç oturum başlatılmamış -> pasif_gun tetikleyicisi
    {
      blockId: 104,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Analitik geometri temel kurallar',
      baslangicZamani: dayAt(-1, 17, 0),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 105,
      userId: 1,
      dersAdi: 'Kimya',
      konuNotu: 'Gazlar ve kısmi basınç',
      baslangicZamani: dayAt(-1, 18, 0),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    // Bugün
    {
      blockId: 106,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Fonksiyon grafikleri ve tekrar',
      baslangicZamani: dayAt(0, 16, 30),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 107,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Newton hareket yasaları test çözümü',
      baslangicZamani: dayAt(0, 17, 30),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 108,
      userId: 1,
      dersAdi: 'Türkçe',
      konuNotu: 'Dil bilgisi karma deneme',
      baslangicZamani: dayAt(1, 16, 30),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
  ];

  const sessions: FocusSession[] = [
    {
      sessionId: 201,
      blockId: 101,
      userId: 1,
      hedefSureDk: 50,
      gerceklesenSure: 50,
      gerceklesenSaniye: 3000,
      engellenenUygulamaSayisi: 1,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: dayAt(-3, 17, 0),
      bitisZamani: dayAt(-3, 17, 50),
    },
    {
      sessionId: 202,
      blockId: 102,
      userId: 1,
      hedefSureDk: 50,
      gerceklesenSure: 45,
      gerceklesenSaniye: 2700,
      engellenenUygulamaSayisi: 2,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: dayAt(-3, 18, 0),
      bitisZamani: dayAt(-3, 18, 45),
    },
    {
      sessionId: 203,
      blockId: 103,
      userId: 1,
      hedefSureDk: 50,
      gerceklesenSure: 50,
      gerceklesenSaniye: 3000,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: dayAt(-2, 16, 30),
      bitisZamani: dayAt(-2, 17, 20),
    },
  ];

  const coachLogs: CoachLog[] = [
    {
      logId: 301,
      userId: 1,
      tetikleyiciDurum: 'pasif_gun',
      uretilenMesaj:
        'Dün yoğun bir gün olmuş olabilir, hiç sorun değil. Bugün 50 dakikalık ağır bir blok yerine Matematikten 25 dakikalık hafif bir tekrarla ritmi yeniden yakalayalım mı?',
      onerilenSureDk: 25,
      onerilenDers: 'Matematik',
      kullaniciTepkisi: null,
      olusturulmaZamani: dayAt(0, 9, 0),
    },
  ];

  const parentStats = computeParentSummaryFromData({ blocks, sessions, referenceDate });
  const weeklyMetrics = computeParentWeeklyMetrics({
    gunlukHedefDk: 150,
    sessions,
    blocks,
    referenceDate,
  });
  const demoAcademic = buildDemoAcademicState(referenceDate);
  const examSummary = summarizeTrialExams(demoAcademic.trialExams);
  const demoAnnouncements = buildDemoClassAnnouncements(601);
  const parentSignals = buildParentAcademicSignals({
    academicState: demoAcademic,
    blocks,
    referenceDate,
  });

  const linkedStudents: ParentStudentSummary[] =
    role === 'veli'
      ? [
          {
            baglantiId: 901,
            ogrenciUserId: 1,
            adSoyad: 'Deniz Yılmaz',
            sinifDuzeyi: '11. Sınıf',
            hedefSinav: 'YKS (TYT + AYT)',
            gunlukHedefDk: 150,
            ...parentStats,
            ...weeklyMetrics,
            yaklasanSinavlar: parentSignals.yaklasanSinavlar,
            hataPaternOzeti: parentSignals.hataPaternOzeti,
            sonDenemeOzeti: examSummary.latestExam
              ? {
                  sinavAdi: examSummary.latestExam.sinavAdi,
                  sinavTipi: examSummary.latestExam.sinavTipi,
                  tarih: examSummary.latestExam.tarih,
                  toplamNet: examSummary.latestTotalNet,
                  zayifDers: examSummary.weakestSubject,
                  hedefNet: demoAcademic.hedefNet ?? 85,
                }
              : null,
            sinifDuyuruOzetleri: demoAnnouncements.map((a) => ({
              baslik: a.baslik,
              icerik: a.icerik,
              oncelik: a.oncelik,
              createdAt: a.createdAt,
            })),
            goalContract: {
              sozlesmeId: 1,
              ogrenciUserId: 1,
              haftalikOdakHedefDk: weeklyMetrics.haftalikHedefDk,
              haftalikBlokHedef: 12,
              ogrenciNotu: 'Her gün en az 2 blok Matematik ve 1 blok Fizik tamamlayacağım.',
              veliNotu: 'Akşam 16:30 sonrası çalışma düzeninde destek veriyoruz.',
              ogrenciOnayi: true,
              veliOnayi: true,
              updatedAt: referenceDate.toISOString(),
            },
            gunlukOdakTrendi: buildParentDailyFocusTrend({
              gunlukHedefDk: 150,
              blocks,
              sessions,
              referenceDate,
            }),
            haftalikBloklar: buildParentBlocksWithActualDuration({
              blocks,
              sessions,
            }),
          },
        ]
      : [];

  const pilotCompletedSessions = createDeterministicPilotCompletedSessions(referenceDate);
  const baseTeacherStats = computeTeacherStatsFromSessions({
    completedSessions: pilotCompletedSessions,
    plannedBlocksBySubject: {
      Matematik: 80,
      Fizik: 55,
      Türkçe: 50,
      Kimya: 36,
    },
    totalStudents: 28,
    averageDistractionWarnings: 2.3,
  });

  const teacherStats: TeacherPilotStats = {
    ...baseTeacherStats,
    sinifBazliIstatistikler: {
      801: {
        toplamOgrenci: 5,
        toplamTamamlananOturum: 96,
        ortalamaTamamlanmaOrani: 82,
        ortalamaHaftalikOdakDk: 215,
        ortalamaDikkatUyarisi: 1.9,
        dersDagilimi: [
          { dersAdi: 'Matematik', blokSayisi: 46, tamamlananSayisi: 39 },
          { dersAdi: 'Fizik', blokSayisi: 34, tamamlananSayisi: 28 },
          { dersAdi: 'Türkçe', blokSayisi: 28, tamamlananSayisi: 21 },
          { dersAdi: 'Kimya', blokSayisi: 14, tamamlananSayisi: 8 },
        ],
      },
      802: {
        toplamOgrenci: 4,
        toplamTamamlananOturum: 68,
        ortalamaTamamlanmaOrani: 71,
        ortalamaHaftalikOdakDk: 172,
        ortalamaDikkatUyarisi: 2.7,
        dersDagilimi: [
          { dersAdi: 'Matematik', blokSayisi: 34, tamamlananSayisi: 26 },
          { dersAdi: 'Fizik', blokSayisi: 21, tamamlananSayisi: 16 },
          { dersAdi: 'Türkçe', blokSayisi: 22, tamamlananSayisi: 15 },
          { dersAdi: 'Kimya', blokSayisi: 22, tamamlananSayisi: 11 },
        ],
      },
    },
  };

  return { profile, blocks, sessions, coachLogs, linkedStudents, teacherStats };
}

function buildFullSnapshotForRole(
  role: UserRole,
  referenceDate: Date = new Date()
): FullDemoStateSnapshot {
  const base = createDemoState(referenceDate, role);
  const nowIso = referenceDate.toISOString();

  const pendingFocusApprovals: FocusApprovalRequest[] =
    role === 'veli'
      ? [
          {
            istekId: 501,
            ogrenciUserId: 1,
            ogrenciAdSoyad: 'Deniz Yılmaz',
            blockId: 106,
            dersAdi: 'Matematik',
            hedefSureDk: 50,
            gerceklesenSure: 22,
            gerceklesenSaniye: 1320,
            engellenenUygulamaSayisi: 1,
            kesintiNedeni: 'Mola ihtiyacı nedeniyle kapatma isteği',
            markCompleted: false,
            durum: 'bekliyor',
            veliNotu: null,
            createdAt: nowIso,
          },
        ]
      : [];

  const approvalHistory: FocusApprovalRequest[] =
    role === 'veli'
      ? [
          {
            istekId: 498,
            ogrenciUserId: 1,
            ogrenciAdSoyad: 'Deniz Yılmaz',
            blockId: 102,
            dersAdi: 'Fizik',
            hedefSureDk: 50,
            gerceklesenSure: 45,
            gerceklesenSaniye: 2700,
            engellenenUygulamaSayisi: 2,
            kesintiNedeni: 'Son 5 dk not özeti tamamlandı',
            markCompleted: true,
            durum: 'onaylandi',
            veliNotu: 'Düzenli çalışmanı sürdürüp mola sonrası devam etmeni beğendim.',
            createdAt: new Date(referenceDate.getTime() - 2 * 86400000).toISOString(),
            yanitlanmaZamani: new Date(referenceDate.getTime() - 2 * 86400000 + 600000).toISOString(),
          },
          {
            istekId: 497,
            ogrenciUserId: 1,
            ogrenciAdSoyad: 'Deniz Yılmaz',
            blockId: 105,
            dersAdi: 'Kimya',
            hedefSureDk: 50,
            gerceklesenSure: 14,
            gerceklesenSaniye: 840,
            engellenenUygulamaSayisi: 3,
            kesintiNedeni: 'Dikkat dağılması nedeniyle erken kapatma',
            markCompleted: false,
            durum: 'reddedildi',
            veliNotu: 'Telefonu uzaklaştırıp akşam tekrar 25 dk odak bloğu yapalım.',
            createdAt: new Date(referenceDate.getTime() - 86400000).toISOString(),
            yanitlanmaZamani: new Date(referenceDate.getTime() - 86400000 + 900000).toISOString(),
          },
        ]
      : [];

  const focusRooms: FocusRoomDetail[] = [
    {
      odaId: 701,
      kurucuUserId: 1,
      odaAdi: 'Emir ve Sami ile YKS Matematik',
      davetKodu: 'ODA-DEMO26',
      durum: 'aktif',
      createdAt: nowIso,
      myRole: 'kurucu',
      myStatus: 'onaylandi',
      members: [
        {
          id: 1,
          odaId: 701,
          userId: 1,
          adSoyad: base.profile.adSoyad,
          rol: 'kurucu',
          onayDurumu: 'onaylandi',
          susturulduMu: false,
        },
        {
          id: 2,
          odaId: 701,
          userId: 2,
          adSoyad: 'Emir Demir',
          rol: 'uye',
          onayDurumu: 'onaylandi',
          susturulduMu: false,
        },
        {
          id: 3,
          odaId: 701,
          userId: 3,
          adSoyad: 'Sami Kaya',
          rol: 'uye',
          onayDurumu: 'bekliyor',
          susturulduMu: false,
        },
      ],
      messages: [
        {
          mesajId: 1,
          odaId: 701,
          userId: null,
          gonderenTipi: 'sistem',
          gonderenAd: 'TimeCoach AI Katılımcı',
          icerik:
            'Odak odası aktif. Davet kodu ile katılan üyeler kurucu onayından sonra sohbete katılabilir. @ai yazarak soru sorabilirsiniz.',
          createdAt: nowIso,
        },
        {
          mesajId: 2,
          odaId: 701,
          userId: 2,
          gonderenTipi: 'kullanici',
          gonderenAd: 'Emir Demir',
          icerik: 'Selamlar, ben 50 dakikalık türev tekrarını başlatıyorum!',
          createdAt: nowIso,
        },
      ],
      timer: buildDemoRoomTimer(701),
    },
  ];

  const classGroups: ClassGroupSummary[] = [
    {
      grupId: 801,
      ogretmenUserId: role === 'ogretmen' ? 1 : 99,
      ogretmenAdSoyad: 'Ahmet Kaya (Öğretmen)',
      grupAdi: '11-A Sayısal YKS Grubu',
      davetKodu: 'SNF-DEMO11',
      uyeSayisi: 5,
      uyeler: [
        { userId: 1, adSoyad: 'Deniz Yılmaz', joinedAt: nowIso },
        { userId: 2, adSoyad: 'Elif Aydın', joinedAt: nowIso },
        { userId: 3, adSoyad: 'Emir Demir', joinedAt: nowIso },
        { userId: 4, adSoyad: 'Sami Kaya', joinedAt: nowIso },
        { userId: 5, adSoyad: 'Zeynep Arslan', joinedAt: nowIso },
      ],
      createdAt: nowIso,
      announcements: buildDemoClassAnnouncements(801),
      assignments: [
        {
          odevId: 901,
          grupId: 801,
          baslik: 'Türev ve Ekstremum 20 Soruluk Tarama',
          aciklama:
            'Soruları çözüp takıldığın adımların kısa açıklamasını veya fotoğrafını gönder.',
          dosyaUrl: null,
          dosyaAdi: null,
          sonTarih: new Date(referenceDate.getTime() + 3 * 86400000).toISOString(),
          createdAt: nowIso,
          mySubmission: null,
          submissions:
            role === 'ogretmen'
              ? [
                  {
                    cevapId: 1,
                    odevId: 901,
                    ogrenciUserId: 1,
                    ogrenciAdSoyad: 'Deniz Yılmaz',
                    cevapMetni:
                      '18/20 doğru, 14. soruda yerel maksimum türev işaret tablosunda takıldım.',
                    cevapDosyaUrl: null,
                    cevapDosyaAdi: null,
                    notPuan: null,
                    ogretmenGeriBildirimi: null,
                    createdAt: nowIso,
                  },
                  {
                    cevapId: 2,
                    odevId: 901,
                    ogrenciUserId: 2,
                    ogrenciAdSoyad: 'Elif Aydın',
                    cevapMetni:
                      '16/20 doğru, türev extremum işaret tablosunu karıştırdım ve son 3 soruda sürem yetmedi.',
                    cevapDosyaUrl: null,
                    cevapDosyaAdi: null,
                    notPuan: null,
                    ogretmenGeriBildirimi: null,
                    createdAt: nowIso,
                  },
                ]
              : undefined,
        },
      ],
    },
    ...(role === 'ogretmen'
      ? [
          {
            grupId: 802,
            ogretmenUserId: 1,
            ogretmenAdSoyad: 'Ahmet Kaya (Öğretmen)',
            grupAdi: '12-B AYT Matematik Grubu',
            davetKodu: 'SNF-AYT12',
            uyeSayisi: 4,
            uyeler: [
              { userId: 11, adSoyad: 'Mert Şahin', joinedAt: nowIso },
              { userId: 12, adSoyad: 'Selin Aksoy', joinedAt: nowIso },
              { userId: 13, adSoyad: 'Kaan Yıldız', joinedAt: nowIso },
              { userId: 14, adSoyad: 'Ece Çelik', joinedAt: nowIso },
            ],
            createdAt: nowIso,
            announcements: [
              {
                duyuruId: 80201,
                grupId: 802,
                yazarAdSoyad: 'Ahmet Kaya (Öğretmen)',
                baslik: 'AYT İntegral Alan Tekrarı',
                icerik: 'Hafta sonu denemesi öncesi integral alan testlerini tamamlamayı unutmayın.',
                oncelik: 'normal' as const,
                pinned: false,
                createdAt: nowIso,
              },
            ],
            assignments: [
              {
                odevId: 902,
                grupId: 802,
                baslik: 'Belirli İntegral ve Alan 15 Soru',
                aciklama: 'Grafik altında kalan alan sorularında çözüm adımlarını paylaşın.',
                dosyaUrl: null,
                dosyaAdi: null,
                sonTarih: new Date(referenceDate.getTime() + 5 * 86400000).toISOString(),
                createdAt: nowIso,
                mySubmission: null,
                submissions: [
                  {
                    cevapId: 3,
                    odevId: 902,
                    ogrenciUserId: 11,
                    ogrenciAdSoyad: 'Mert Şahin',
                    cevapMetni: '14/15 doğru, mutlak değerli integral sınırlarında ufak işlem hatası yaptım.',
                    cevapDosyaUrl: null,
                    cevapDosyaAdi: null,
                    notPuan: '90/100',
                    ogretmenGeriBildirimi: 'Sınır değişimlerini ayrıca kontrol etmen çok iyi olmuş.',
                    createdAt: nowIso,
                  },
                ],
              },
            ],
          },
        ]
      : []),
  ];

  return {
    ...base,
    pendingFocusApprovals,
    approvalHistory,
    focusRooms,
    classGroups,
    academicState: buildDemoAcademicState(referenceDate),
    parentInvite: null,
    approvedParents:
      role === 'ogrenci'
        ? [
            {
              baglantiId: 901,
              veliAdSoyad: 'Selin Yılmaz (Veli)',
              veliEmail: 'veli@timecoach.ai',
              olusturulmaTarihi: nowIso,
            },
          ]
        : [],
    hasLinkedParent: role === 'ogrenci',
    goalContract: null,
    guideMessages: [],
  };
}

export const INITIAL_DEMO_STATE: Record<UserRole, FullDemoStateSnapshot> = {
  ogrenci: buildFullSnapshotForRole('ogrenci'),
  veli: buildFullSnapshotForRole('veli'),
  ogretmen: buildFullSnapshotForRole('ogretmen'),
};

export function createInitialDemoSnapshot(role: UserRole = 'ogrenci'): FullDemoStateSnapshot {
  return structuredClone(INITIAL_DEMO_STATE[role] ?? INITIAL_DEMO_STATE.ogrenci);
}

