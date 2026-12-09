// src/utils/coach.ts
// AŞAMA 5: Son 7 Günlük Çalışma Analizi, Pasiflik Tespiti ve Empatik AI Koç Prompt Üreticisi.

import type {
  CoachTrigger,
  FocusSession,
  StudyBlock,
  UserProfile,
  WeeklyAnalysis,
} from '../types/timecoach';

function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DAY_LABELS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

/**
 * Öğrencinin son 7 günlük çalışma bloklarını ve odak oturumlarını analiz eder.
 * Dün hiç oturum başlatılmamışsa 'pasif_gun' durumunu tetikler.
 */
export function analyzeLast7Days(
  blocks: StudyBlock[],
  sessions: FocusSession[],
  referenceDate: Date = new Date()
): WeeklyAnalysis {
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 6);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday);

  // Günlük kırılım haritası (son 7 gün)
  const dailyMap = new Map<string, { label: string; focusedMinutes: number; sessionsCount: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toLocalDateKey(d);
    dailyMap.set(key, {
      label: DAY_LABELS_TR[d.getDay()],
      focusedMinutes: 0,
      sessionsCount: 0,
    });
  }

  const recentBlocks = blocks.filter((b) => {
    const t = new Date(b.baslangicZamani).getTime();
    return t >= sevenDaysAgo.getTime() && t <= today.getTime() + 24 * 60 * 60 * 1000;
  });

  const recentSessions = sessions.filter((s) => {
    const t = new Date(s.baslangicZamani).getTime();
    return t >= sevenDaysAgo.getTime() && t <= today.getTime() + 24 * 60 * 60 * 1000;
  });

  let yesterdaySessionsCount = 0;
  let totalFocusedMinutes = 0;
  let totalDistractionWarnings = 0;

  for (const session of recentSessions) {
    const key = toLocalDateKey(session.baslangicZamani);
    if (key === yesterdayKey) {
      yesterdaySessionsCount += 1;
    }
    totalFocusedMinutes += session.gerceklesenSure;
    totalDistractionWarnings += session.engellenenUygulamaSayisi;

    const entry = dailyMap.get(key);
    if (entry) {
      entry.focusedMinutes += session.gerceklesenSure;
      entry.sessionsCount += 1;
    }
  }

  const yesterdayPlannedCount = recentBlocks.filter(
    (b) => toLocalDateKey(b.baslangicZamani) === yesterdayKey
  ).length;

  const totalPlannedBlocks = recentBlocks.length;
  const completedBlocksCount = recentBlocks.filter((b) => b.durum === 'tamamlandi').length;
  const completionRate =
    totalPlannedBlocks > 0 ? Math.round((completedBlocksCount / totalPlannedBlocks) * 100) : 0;

  // Dün hiç oturum yoksa (veya dün planlı blok olup oturum yapılmadıysa) pasif gün sayılır
  const inactiveYesterday = yesterdaySessionsCount === 0;

  // Tetikleyici durum belirleme (yerel kural motoru)
  let trigger: CoachTrigger = 'basari';
  let recommendedDurationDk = 45;

  if (inactiveYesterday) {
    trigger = 'pasif_gun';
    recommendedDurationDk = 25; // Hedefi küçült (50 dk yerine 25 dk)
  } else if (totalDistractionWarnings >= 4 || completionRate < 50) {
    trigger = 'dusuk_odak';
    recommendedDurationDk = 30;
  }

  // En çok bekleyen veya dün kaçırılan dersi öner
  const missedOrPending =
    recentBlocks.find(
      (b) => toLocalDateKey(b.baslangicZamani) === yesterdayKey && b.durum !== 'tamamlandi'
    ) ?? recentBlocks.find((b) => b.durum === 'bekliyor');

  const recommendedSubject = missedOrPending?.dersAdi ?? 'Matematik';

  return {
    totalPlannedBlocks,
    completedBlocksCount,
    completionRate,
    totalFocusedMinutes,
    totalSessions: recentSessions.length,
    totalDistractionWarnings,
    yesterdaySessionsCount,
    yesterdayPlannedCount,
    inactiveYesterday,
    trigger,
    recommendedDurationDk,
    recommendedSubject,
    dailyBreakdown: Array.from(dailyMap.entries()).map(([dateKey, stats]) => ({
      dateKey,
      ...stats,
    })),
  };
}

/**
 * Gemini API'ye gönderilecek empatik AI Koç sistem yönergesi ve kullanıcı verisi prompt'unu oluşturur.
 */
export function buildCoachPrompt(params: {
  analysis: WeeklyAnalysis;
  user: Pick<UserProfile, 'adSoyad' | 'sinifDuzeyi' | 'hedefSinav' | 'oturumSuresiDk'>;
  mode: 'coaching' | 'optimize';
}): { systemInstruction: string; userPrompt: string } {
  const { analysis, user, mode } = params;

  const systemInstruction = `Sen TimeCoach AI'nın lise öğrencileri için çalışan empatik, yargılayıcı olmayan çalışma koçusun.
Kurallar:
- Asla suçlayıcı, baskıcı veya azarlayıcı olma ("neden çalışmadın" gibi ifadeler yasak).
- Öğrenci dün veya son günlerde aksattıysa hedefi küçült (örneğin ${user.oturumSuresiDk} dakika yerine ${analysis.recommendedDurationDk} dakikalık hafif bir başlangıç öner).
- Türkçe, samimi, net ve en fazla 2-3 cümlelik doğrudan uygulanabilir bir mesaj yaz.
- Öğrencinin adını veya sınıf/sınav bağlamını doğal bir şekilde kullan.`;

  if (mode === 'optimize') {
    const userPrompt = `Öğrenci: ${user.adSoyad} (${user.sinifDuzeyi}, Hedef: ${user.hedefSinav})
Son 7 gün verisi:
- Planlanan blok: ${analysis.totalPlannedBlocks}, Tamamlanan blok: ${analysis.completedBlocksCount} (%${analysis.completionRate})
- Toplam odak süresi: ${analysis.totalFocusedMinutes} dk (${analysis.totalSessions} oturum)
- Dikkat dağınıklığı uyarısı sayısı: ${analysis.totalDistractionWarnings}
- Dün yapılan oturum: ${analysis.yesterdaySessionsCount}

Görevin: Öğrencinin haftalık programını daha sürdürülebilir hale getirmek için 2 somut, yargılayıcı olmayan optimizasyon önerisi ver (ör. blok süresini ${analysis.recommendedDurationDk} dakikaya indirme veya ${analysis.recommendedSubject} dersini günün daha enerjik bir saatine alma).`;

    return { systemInstruction, userPrompt };
  }

  const userPrompt = `Tetikleyici durum: ${analysis.trigger}
Öğrenci: ${user.adSoyad} (${user.sinifDuzeyi}, Hedef: ${user.hedefSinav})
Normal blok süresi: ${user.oturumSuresiDk} dk
Önerilen mikro hedef süresi: ${analysis.recommendedDurationDk} dk
Önerilen ders: ${analysis.recommendedSubject}
Son 7 gün özeti: ${analysis.totalSessions} oturum, ${analysis.totalFocusedMinutes} dk toplam odak, dün oturum sayısı: ${analysis.yesterdaySessionsCount}, dikkat uyarısı: ${analysis.totalDistractionWarnings}.

Görevin: Öğrenciye şu an göstereceğimiz bildirim kartı için empatik ve motive edici kısa koçluk mesajını üret.`;

  return { systemInstruction, userPrompt };
}
