// src/utils/demoSeed.ts
// Hesap açmadan veya ?autostart=1 ile uçtan uca akışı test etmek için deterministik demo verisi.
// Öğrenci, Veli ve Öğretmen rollerinin her biri için örnek veri üretir.

import type {
  CoachLog,
  FocusSession,
  ParentStudentSummary,
  StudyBlock,
  TeacherPilotStats,
  UserProfile,
  UserRole,
  WeeklyAvailability,
} from '../types/timecoach';
import { computeParentSummaryFromData } from './guide.ts';
import {
  computeTeacherStatsFromSessions,
  createDeterministicPilotCompletedSessions,
} from './metrics.ts';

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
            haftalikBloklar: blocks.map((b) => ({
              blockId: b.blockId,
              dersAdi: b.dersAdi,
              baslangicZamani: b.baslangicZamani,
              sureDk: b.sureDk,
              durum: b.durum,
            })),
          },
        ]
      : [];

  const pilotCompletedSessions = createDeterministicPilotCompletedSessions(referenceDate);
  const teacherStats: TeacherPilotStats = computeTeacherStatsFromSessions({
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

  return { profile, blocks, sessions, coachLogs, linkedStudents, teacherStats };
}
