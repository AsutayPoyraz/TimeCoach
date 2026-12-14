// src/utils/visionPreview.ts
// 2030 Eğitim Vizyonu etkileşimli önizleme modülleri için saf hesaplama ve içerik yardımcıları.

import { addMinutes } from './metrics';

export type VisionModuleId = 'planner' | 'focus' | 'coach';
export type ShowcaseRoleId = 'ogrenci' | 'veli' | 'ogretmen';

export const DEFAULT_GRID_OPACITY_PCT = 25;

export function clampGridOpacityPct(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GRID_OPACITY_PCT;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeGridAlpha(opacityPct: number): {
  pct: number;
  darkAlpha: number;
  lightAlpha: number;
} {
  const pct = clampGridOpacityPct(opacityPct);
  const ratio = pct / 100;
  return {
    pct,
    darkAlpha: Number((0.12 * ratio).toFixed(4)),
    lightAlpha: Number((0.16 * ratio).toFixed(4)),
  };
}

export const DEFAULT_BOX_GLASS_PCT = 45;

export function clampBoxGlassPct(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BOX_GLASS_PCT;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeBoxGlassStyle(glassPct: number): {
  pct: number;
  darkAlpha: number;
  darkInnerAlpha: number;
  darkModalAlpha: number;
  lightAlpha: number;
  lightInnerAlpha: number;
  lightModalAlpha: number;
  oledAlpha: number;
  oledModalAlpha: number;
  blurPx: number;
} {
  const pct = clampBoxGlassPct(glassPct);
  const tLow = pct <= 50 ? pct / 50 : 1;
  const tHigh = pct > 50 ? (pct - 50) / 50 : 0;

  // %0 = Opak (katı), %50 = Buğulu Cam (arka plan hafif görünür), %100 = Cam (en şeffaf)
  const darkAlpha = Number((0.97 - 0.45 * tLow - 0.28 * tHigh).toFixed(4));
  const darkInnerAlpha = Number((0.95 - 0.39 * tLow - 0.24 * tHigh).toFixed(4));
  const lightAlpha = Number((0.98 - 0.34 * tLow - 0.28 * tHigh).toFixed(4));
  const lightInnerAlpha = Number((0.96 - 0.30 * tLow - 0.26 * tHigh).toFixed(4));
  const oledAlpha = Number((0.98 - 0.38 * tLow - 0.28 * tHigh).toFixed(4));

  const darkModalAlpha = Number(Math.max(darkAlpha, 0.88).toFixed(4));
  const lightModalAlpha = Number(Math.max(lightAlpha, 0.90).toFixed(4));
  const oledModalAlpha = Number(Math.max(oledAlpha, 0.92).toFixed(4));

  const blurPx =
    pct === 0
      ? 0
      : pct <= 50
        ? Number((2.6 - tLow * 1.1).toFixed(1))
        : Number((1.5 - tHigh * 1.1).toFixed(1));

  return {
    pct,
    darkAlpha,
    darkInnerAlpha,
    darkModalAlpha,
    lightAlpha,
    lightInnerAlpha,
    lightModalAlpha,
    oledAlpha,
    oledModalAlpha,
    blurPx,
  };
}

export interface TimelinePreviewItem {
  time: string;
  endTime: string;
  timeRange: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  isBreak?: boolean;
}

export interface RuleSchedulePreview {
  block1Dk: number;
  block2Dk: number;
  breakDk: number;
  ruleSummary: string;
  badgeLabel: string;
  items: TimelinePreviewItem[];
}

export function calculateRuleSchedulePreview(
  energyPct: number,
  loadPct: number
): RuleSchedulePreview {
  const energy = Math.max(20, Math.min(100, Math.round(energyPct)));
  const load = Math.max(20, Math.min(100, Math.round(loadPct)));

  // Enerji yükseldikçe odak bloğu uzar; yoğunluk arttıkça mola tamponu ve dengeleme devreye girer
  const rawBlock1 = 40 + Math.round((energy - 20) * 0.44);
  const block1Dk = Math.max(40, Math.min(75, Math.round(rawBlock1 / 5) * 5));

  const rawBlock2 = Math.max(35, block1Dk - (load >= 75 ? 15 : 10));
  const block2Dk = Math.max(35, Math.min(70, Math.round(rawBlock2 / 5) * 5));

  const breakDk = load >= 75 || energy <= 40 ? 15 : 10;

  const block1Start = '16:30';
  const block1End = addMinutes(block1Start, block1Dk);
  const breakStart = block1End;
  const breakEnd = addMinutes(breakStart, breakDk);
  const block2Start = breakEnd;
  const block2End = addMinutes(block2Start, block2Dk);

  let badgeLabel = 'Gerçekçi Hedef';
  if (energy <= 40) {
    badgeLabel = 'Koruyucu Ritim';
  } else if (load >= 80) {
    badgeLabel = 'Sınav Haftası Dengesi';
  }

  return {
    block1Dk,
    block2Dk,
    breakDk,
    ruleSummary: `Kural: ${block1Dk}–${block2Dk} dk odak blokları + ${breakDk} dk zorunlu mola tamponu`,
    badgeLabel,
    items: [
      {
        time: block1Start,
        endTime: block1End,
        timeRange: `${block1Start} – ${block1End}`,
        title: 'AYT Matematik — Türev Uygulamaları',
        subtitle:
          energy >= 65 ? 'Yüksek bilişsel odak bloğu' : 'Yumuşatılmış temel soru tekrar bloğu',
        durationLabel: `${block1Dk} dk Odak`,
      },
      {
        time: breakStart,
        endTime: breakEnd,
        timeRange: `${breakStart} – ${breakEnd}`,
        title: 'Zorunlu Zihinsel Dinlenme & Ekran Molası',
        subtitle: 'Göz ve dikkat yenileme tamponu',
        durationLabel: `${breakDk} dk Mola`,
        isBreak: true,
      },
      {
        time: block2Start,
        endTime: block2End,
        timeRange: `${block2Start} – ${block2End}`,
        title: 'Paragraf & Günlük Tekrar Özeti',
        subtitle: `Yoğunluk (%${load}) seviyesine göre dengelendi`,
        durationLabel: `${block2Dk} dk Odak`,
      },
    ],
  };
}

export interface CoachScenario {
  id: string;
  label: string;
  studentQuote: string;
  coachReply: string;
  toneLabel: string;
}

export const EMPATHETIC_COACH_SCENARIOS: CoachScenario[] = [
  {
    id: 'tired',
    label: 'Bugün çok yorgunum',
    studentQuote: '"Bugün okul çok yorucuydu, masaya oturacak hiç enerjim kalmadı."',
    coachReply:
      '"Yorgun hissetmen çok doğal; zihinsel pilin düşükken kendini 2 saatlik ağır testlere zorlamak verim getirmez. Bugünkü hedefi sadece 20 dakikalık hafif konu tekrarlarıyla güncelleyip erken dinlenmeye geçmeni öneririm."',
    toneLabel: 'Empatik Ton Aktif',
  },
  {
    id: 'piled',
    label: 'Konular birikti, yetişmeyecek',
    studentQuote: '"Deneme netlerim sabit kaldı ve önümde yetişmeyecek gibi duran bir sürü konu var."',
    coachReply:
      '"Tüm müfredatı aynı anda bitirmeye çalışmak zihni kilitler. Gel bu haftayı yalnızca en yüksek getirili 2 konuya odaklayalım; günde 2 gerçekçi odak bloğuyla bile 14 günde büyük fark kapanır."',
    toneLabel: 'Önceliklendirme Modu',
  },
  {
    id: 'distracted',
    label: 'Odaklanamıyorum',
    studentQuote: '"Kitabın başına oturuyorum ama 5 dakika geçmeden telefonumda veya başka düşüncelerde buluyorum kendimi."',
    coachReply:
      '"Bu senin iradesizliğin değil, görev başlangıcındaki bilişsel sürtünme. İlk bloğu 15 dakikalık mikro hedefe indirip Web Odak Kalkanını açalım; ilk 5 soruyu çözünce akış kendiliğinden gelecek."',
    toneLabel: 'Mikro Başlangıç Desteği',
  },
];

export interface RoleCardItem {
  kicker: string;
  title: string;
  metric: string;
  description: string;
}

export interface RoleShowcaseConfig {
  id: ShowcaseRoleId;
  label: string;
  cards: RoleCardItem[];
}

export const ROLE_SHOWCASE_DATA: Record<ShowcaseRoleId, RoleShowcaseConfig> = {
  ogrenci: {
    id: 'ogrenci',
    label: 'Öğrenci Paneli',
    cards: [
      {
        kicker: 'Öğrenci Kişisel Takvimi',
        title: 'Bugünkü Gerçekçi Odak Planı',
        metric: '85 / 120 dk Tamamlandı',
        description:
          'AYT Matematik ve Paragraf blokları zihinsel enerji seviyene göre otomatik ölçeklendi.',
      },
      {
        kicker: 'BYOK Şifreli AI Koç',
        title: 'Yargılamayan Mikro Öneri',
        metric: '3 Aktif Mikro Adım',
        description:
          'Akşam yorgunluğu algılandığı için son blok 25 dakikalık hafif tekrar olarak güncellendi.',
      },
      {
        kicker: 'Veli Paylaşım Kontrolü',
        title: 'Tek Kullanımlık Davet Kodu',
        metric: 'Yalnızca Haftalık Özet',
        description:
          'Sohbet geçmişin ve tarayıcı sekmelerin gizli tutulur; yalnızca ritim özeti paylaşılır.',
      },
    ],
  },
  veli: {
    id: 'veli',
    label: 'Veli Özet Görünümü',
    cards: [
      {
        kicker: 'Mahremiyet Korumalı Özet',
        title: 'Haftalık Çalışma Ritmi',
        metric: '5 / 6 Gün Düzenli',
        description:
          'Deniz bu hafta belirlediği gerçekçi çalışma bloklarının %84’ünü istikrarlı biçimde tamamladı.',
      },
      {
        kicker: 'Denge & Dinlenme',
        title: 'Tükenmişlik Önleme Göstergesi',
        metric: 'Sağlıklı Denge',
        description:
          'Çalışma ve dinlenme molaları dengeli ilerliyor; aşırı yüklenme sinyali bulunmuyor.',
      },
      {
        kicker: 'Gizlilik Sınırı Aktif',
        title: 'Paylaşılmayan Veriler',
        metric: 'Tam Koruma',
        description:
          'AI Koç sohbet içerikleri ve anlık tarayıcı sekmeleri veli görünümüne kapalıdır.',
      },
    ],
  },
  ogretmen: {
    id: 'ogretmen',
    label: 'Öğretmen Sınıf Ritmi',
    cards: [
      {
        kicker: '11-SAY-A Sınıf Ritmi',
        title: 'Haftalık Kazanım İlerlemesi',
        metric: '%78 Ortalama Uyum',
        description:
          'Sınıf genelinde Türev uygulamaları haftalık hedef planına yüksek uyumla devam ediyor.',
      },
      {
        kicker: 'Rehberlik Önceliği',
        title: 'Destek Önerilen Öğrenciler',
        metric: '2 Öğrenci · Nazik Takip',
        description:
          'Sınav kaygısı ve yoğunluk bildiren 2 öğrenciye mikro-adım planı önerildi.',
      },
      {
        kicker: 'Pedagojik Geri Bildirim',
        title: 'Sınıf Ödev Yükü Dengesi',
        metric: 'Optimal Seviye',
        description:
          'Verilen haftalık ödev süresi öğrencilerin günlük 90 dk odak sınırıyla uyumlu.',
      },
    ],
  },
};
