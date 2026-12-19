// src/utils/onboardingWizard.ts
// 60 Saniyede Akıllı Kurulum Sihirbazı saf mantık modülü:
// Sınıf düzeyi, hedef bölüm/sınav, günlük süre, enerji zamanı ve zayıf 2 derse göre
// haftalık müsaitlik, hedef net ve öncelikli başlangıç çalışma bloklarını üretir.

import type {
  PeakEnergySlot,
  SubjectPreference,
  UserRole,
  WeeklyAvailability,
} from '../types/timecoach.ts';

export type OnboardingTargetGoal =
  | 'tip'
  | 'muhendislik'
  | 'hukuk'
  | 'fen_lisesi'
  | 'genel';

export type OnboardingEnergySlot = Exclude<PeakEnergySlot, 'ozel'>;

export interface OnboardingDepartmentPreset {
  id: OnboardingTargetGoal;
  label: string;
  description: string;
  recommendedExam: string;
  recommendedNet: number;
  coreSubjects: string[];
}

export interface SmartOnboardingInput {
  sinifDuzeyi: string;
  hedefSinav: string;
  targetGoal: OnboardingTargetGoal;
  dailyMinutes: number;
  energySlot: OnboardingEnergySlot;
  weakSubjects: string[];
}

export interface StarterBlockDraft {
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
}

export interface SmartOnboardingPlanResult {
  sinifDuzeyi: string;
  hedefSinav: string;
  targetGoalLabel: string;
  gunlukHedefDk: number;
  oturumSuresiDk: number;
  molaSuresiDk: number;
  recommendedNet: number;
  haftalikMusaitlik: WeeklyAvailability;
  starterBlocks: StarterBlockDraft[];
  summaryLines: string[];
}

export const ONBOARDING_COMPLETED_PREFIX = 'timecoach_smart_onboarding_done_v1_';

export const ONBOARDING_DEPARTMENT_PRESETS: OnboardingDepartmentPreset[] = [
  {
    id: 'tip',
    label: 'Tıp / Sağlık Bilimleri',
    description: 'Yüksek AYT Fen + Matematik ağırlıklı program ve 100+ hedef net.',
    recommendedExam: 'YKS (TYT + AYT Sayısal)',
    recommendedNet: 102,
    coreSubjects: ['Matematik', 'Biyoloji', 'Kimya', 'Fizik', 'Türkçe'],
  },
  {
    id: 'muhendislik',
    label: 'Mühendislik / Yazılım',
    description: 'Matematik ve Fizik öncelikli sayısal deneme & problem rutini.',
    recommendedExam: 'YKS (TYT + AYT Sayısal)',
    recommendedNet: 92,
    coreSubjects: ['Matematik', 'Fizik', 'Kimya', 'Türkçe', 'Biyoloji'],
  },
  {
    id: 'hukuk',
    label: 'Hukuk / İşletme (EA)',
    description: 'Edebiyat, Matematik ve Paragraf odaklı dengeli EA temposu.',
    recommendedExam: 'YKS (TYT + AYT Eşit Ağırlık)',
    recommendedNet: 88,
    coreSubjects: ['Matematik', 'Edebiyat', 'Türkçe', 'Tarih', 'Coğrafya'],
  },
  {
    id: 'fen_lisesi',
    label: 'Fen Lisesi / Nitelikli Okul',
    description: 'LGS yeni nesil Matematik ve Fen bilimleri ağırlıklı plan.',
    recommendedExam: 'LGS',
    recommendedNet: 82,
    coreSubjects: ['Matematik', 'Fen Bilimleri', 'Türkçe', 'T.C. İnkılap', 'İngilizce'],
  },
  {
    id: 'genel',
    label: 'Okul Başarısı & Genel Hazırlık',
    description: 'Sınıf düzeyine uygun yazılı, konu pekiştirme ve düzenli tekrar planı.',
    recommendedExam: 'Okul Sınavları + Temel Deneme',
    recommendedNet: 74,
    coreSubjects: ['Matematik', 'Türkçe', 'Fizik', 'Kimya', 'İngilizce'],
  },
];

export const ONBOARDING_EXAM_OPTIONS = [
  'YKS (TYT + AYT)',
  'TYT',
  'LGS',
  'Okul Sınavları + Bursluluk',
] as const;

export function getSuggestedExamForGrade(grade: string): string {
  const normalized = grade.trim().toLowerCase();
  if (normalized.startsWith('8.')) return 'LGS';
  if (
    normalized.startsWith('5.') ||
    normalized.startsWith('6.') ||
    normalized.startsWith('7.') ||
    normalized.startsWith('1.') ||
    normalized.startsWith('2.') ||
    normalized.startsWith('3.') ||
    normalized.startsWith('4.')
  ) {
    return 'Okul Sınavları + Bursluluk';
  }
  return 'YKS (TYT + AYT)';
}

export function getSubjectChoicesForOnboarding(
  sinifDuzeyi: string,
  hedefSinav: string,
  targetGoal: OnboardingTargetGoal
): string[] {
  const preset =
    ONBOARDING_DEPARTMENT_PRESETS.find((p) => p.id === targetGoal) ??
    ONBOARDING_DEPARTMENT_PRESETS[4];
  const isLgs =
    hedefSinav.toUpperCase().includes('LGS') || sinifDuzeyi.trim().startsWith('8.');
  if (isLgs && targetGoal !== 'fen_lisesi') {
    return ['Matematik', 'Fen Bilimleri', 'Türkçe', 'T.C. İnkılap', 'İngilizce', 'Din Kültürü'];
  }
  return [...preset.coreSubjects];
}

export function clampOnboardingMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 150;
  return Math.max(60, Math.min(300, Math.round(minutes / 15) * 15));
}

export function getEnergySlotScheduleWindow(energySlot: OnboardingEnergySlot): {
  baslangicSaati: string;
  bitisSaati: string;
  peakStartHour: number;
  peakEndHour: number;
  starterHour: number;
  label: string;
} {
  if (energySlot === 'sabah') {
    return {
      baslangicSaati: '08:30',
      bitisSaati: '12:30',
      peakStartHour: 8,
      peakEndHour: 12,
      starterHour: 9,
      label: 'Sabah (08:00 – 12:00)',
    };
  }
  if (energySlot === 'ogle') {
    return {
      baslangicSaati: '13:00',
      bitisSaati: '17:30',
      peakStartHour: 12,
      peakEndHour: 16,
      starterHour: 14,
      label: 'Öğleden Sonra (12:00 – 16:00)',
    };
  }
  return {
    baslangicSaati: '17:00',
    bitisSaati: '21:30',
    peakStartHour: 17,
    peakEndHour: 21,
    starterHour: 18,
    label: 'Akşam (17:00 – 21:00)',
  };
}

export function buildSmartOnboardingPlan(
  input: SmartOnboardingInput,
  referenceDate: Date = new Date()
): SmartOnboardingPlanResult {
  const preset =
    ONBOARDING_DEPARTMENT_PRESETS.find((p) => p.id === input.targetGoal) ??
    ONBOARDING_DEPARTMENT_PRESETS[4];
  const dailyMinutes = clampOnboardingMinutes(input.dailyMinutes);
  const oturumSuresiDk = dailyMinutes <= 90 ? 35 : dailyMinutes <= 180 ? 45 : 50;
  const molaSuresiDk = 10;

  const subjectPool = getSubjectChoicesForOnboarding(
    input.sinifDuzeyi,
    input.hedefSinav,
    input.targetGoal
  );

  const uniqueWeak: string[] = [];
  for (const s of input.weakSubjects) {
    const clean = s.trim();
    if (clean && !uniqueWeak.includes(clean)) {
      uniqueWeak.push(clean);
    }
    if (uniqueWeak.length >= 2) break;
  }

  const orderedSubjects = [
    ...uniqueWeak,
    ...subjectPool.filter((s) => !uniqueWeak.includes(s)),
  ].slice(0, 5);

  const weeklyTotalHours = Math.max(7, Math.round((dailyMinutes * 6) / 60));
  const dersler: SubjectPreference[] = orderedSubjects.map((dersAdi, idx) => {
    const isWeak = uniqueWeak.includes(dersAdi);
    const weight = isWeak ? 0.28 : idx < 3 ? 0.16 : 0.12;
    const targetHours = Math.max(2, Math.round(weeklyTotalHours * weight));
    return {
      dersAdi,
      haftalikSaatHedefi: targetHours,
      oncelik: isWeak ? 'yuksek' : idx === 0 || idx === 1 ? 'orta' : 'normal',
    };
  });

  const energyWindow = getEnergySlotScheduleWindow(input.energySlot);
  const haftalikMusaitlik: WeeklyAvailability = {
    musaitGunler: [0, 1, 2, 3, 4, 5],
    baslangicSaati: energyWindow.baslangicSaati,
    bitisSaati: energyWindow.bitisSaati,
    dersler,
    dikkatDagiticiSiteler: [
      'instagram.com',
      'tiktok.com',
      'youtube.com',
      'twitter.com',
      'twitch.tv',
    ],
    peakEnergySlot: input.energySlot,
    peakStartHour: energyWindow.peakStartHour,
    peakEndHour: energyWindow.peakEndHour,
  };

  const focusSubjects = uniqueWeak.length > 0 ? uniqueWeak : orderedSubjects.slice(0, 2);
  const starterBlocks: StarterBlockDraft[] = focusSubjects.map((dersAdi, index) => {
    const dt = new Date(referenceDate);
    dt.setDate(dt.getDate() + index + 1);
    dt.setHours(energyWindow.starterHour, 0, 0, 0);
    return {
      dersAdi,
      konuNotu: `60 Sn Akıllı Kurulum · ${dersAdi} Öncelik Güçlendirme`,
      baslangicZamani: dt.toISOString(),
      sureDk: oturumSuresiDk,
      molaDk: molaSuresiDk,
    };
  });

  const isLgs =
    input.hedefSinav.toUpperCase().includes('LGS') ||
    input.sinifDuzeyi.trim().startsWith('8.');
  const recommendedNet = isLgs
    ? input.targetGoal === 'fen_lisesi'
      ? 82
      : 74
    : preset.recommendedNet;

  const summaryLines = [
    `${input.sinifDuzeyi} · ${input.hedefSinav} (${preset.label})`,
    `Günlük ${dailyMinutes} dk hedef (${oturumSuresiDk} dk odak / ${molaSuresiDk} dk mola)`,
    `Zirve enerji penceresi: ${energyWindow.label}`,
    focusSubjects.length > 0
      ? `Öncelik verilen dersler: ${focusSubjects.join(' & ')}`
      : `Önerilen başlangıç dersleri: ${orderedSubjects.slice(0, 2).join(' & ')}`,
    `Önerilen deneme hedefi: ${recommendedNet} net`,
  ];

  return {
    sinifDuzeyi: input.sinifDuzeyi,
    hedefSinav: input.hedefSinav,
    targetGoalLabel: preset.label,
    gunlukHedefDk: dailyMinutes,
    oturumSuresiDk,
    molaSuresiDk,
    recommendedNet,
    haftalikMusaitlik,
    starterBlocks,
    summaryLines,
  };
}

export function resolveOnboardingCompletedKey(uid: string): string {
  return `${ONBOARDING_COMPLETED_PREFIX}${uid || 'default'}`;
}

export function readOnboardingCompleted(
  uid: string,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null
): boolean {
  if (!storage || !uid) return false;
  try {
    return storage.getItem(resolveOnboardingCompletedKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(
  uid: string,
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage || !uid) return;
  try {
    storage.setItem(resolveOnboardingCompletedKey(uid), '1');
  } catch {
    // yoksay
  }
}

export function shouldAutoPromptOnboarding(params: {
  authMode: 'loading' | 'unauthenticated' | 'supabase' | 'demo';
  role: UserRole | undefined;
  uid: string | undefined;
  blocksCount: number;
  search?: string;
  storage?: Pick<Storage, 'getItem'> | null;
}): boolean {
  if (params.authMode !== 'supabase') return false;
  if (params.role !== 'ogrenci') return false;
  if (!params.uid) return false;
  if (params.blocksCount > 0) return false;
  if (params.search && params.search.includes('autostart=1')) return false;
  return !readOnboardingCompleted(params.uid, params.storage);
}
