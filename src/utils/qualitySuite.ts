// src/utils/qualitySuite.ts
// Saf yardımcı mantıklar:
// - Sessiz saatli bildirim tercihleri (Web Push + tarayıcı hatırlatıcısı)
// - Deneme sonrası "3 Günlük Mini Telafi Planı" (çakışma kontrollü)
// - Tükenmişlik / aşırı yüklenme erken uyarısı (öğrenci & veli için yargılamayan dil)
// - Öğretmen veli toplantısı tek sayfalık yazdırılabilir özet HTML'i (tam HTML kaçışlı)

import type { FocusSession, StudyBlock, TrialExamRecord } from '../types/timecoach';

export interface PushNotificationPrefs {
  enabled: boolean;
  blockReminderMinutes: number;
  quietHoursEnabled: boolean;
  quietStart: string; // HH:MM
  quietEnd: string; // HH:MM
  announceEnabled: boolean;
}

export const PUSH_PREFS_STORAGE_KEY = 'timecoach_push_prefs_v1';

export const DEFAULT_PUSH_PREFS: PushNotificationPrefs = {
  enabled: true,
  blockReminderMinutes: 10,
  quietHoursEnabled: true,
  quietStart: '22:30',
  quietEnd: '07:30',
  announceEnabled: true,
};

function parseHmToMinutes(hm: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallback;
  }
  return h * 60 + min;
}

export function normalizePushPrefs(raw: unknown): PushNotificationPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PUSH_PREFS };
  const obj = raw as Record<string, unknown>;
  const reminderMin = Number(obj.blockReminderMinutes);
  const validStart = typeof obj.quietStart === 'string' && /^\d{2}:\d{2}$/.test(obj.quietStart.trim());
  const validEnd = typeof obj.quietEnd === 'string' && /^\d{2}:\d{2}$/.test(obj.quietEnd.trim());
  return {
    enabled: obj.enabled !== false,
    blockReminderMinutes:
      Number.isFinite(reminderMin) && reminderMin >= 5 && reminderMin <= 60
        ? Math.round(reminderMin)
        : DEFAULT_PUSH_PREFS.blockReminderMinutes,
    quietHoursEnabled: obj.quietHoursEnabled !== false,
    quietStart: validStart ? String(obj.quietStart).trim() : DEFAULT_PUSH_PREFS.quietStart,
    quietEnd: validEnd ? String(obj.quietEnd).trim() : DEFAULT_PUSH_PREFS.quietEnd,
    announceEnabled: obj.announceEnabled !== false,
  };
}

export function isWithinQuietHours(date: Date, prefs: PushNotificationPrefs): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const startMin = parseHmToMinutes(prefs.quietStart, 22 * 60 + 30);
  const endMin = parseHmToMinutes(prefs.quietEnd, 7 * 60 + 30);
  if (startMin === endMin) return false;
  const nowMin = date.getHours() * 60 + date.getMinutes();
  if (startMin > endMin) {
    // Gece yarısını aşan aralık (ör. 22:30 - 07:30)
    return nowMin >= startMin || nowMin < endMin;
  }
  return nowMin >= startMin && nowMin < endMin;
}

export interface RemedialPlanSlot {
  id: string;
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
  reason: string;
}

const CANDIDATE_HOURS = [16, 17, 18, 19, 20];

function overlapsBlock(startMs: number, endMs: number, existingBlocks: StudyBlock[]): boolean {
  return existingBlocks.some((blk) => {
    const bs = new Date(blk.baslangicZamani).getTime();
    if (!Number.isFinite(bs)) return false;
    const be = bs + Math.max(15, blk.sureDk + (blk.molaDk || 0)) * 60_000;
    return startMs < be && endMs > bs;
  });
}

export function buildExamRemedialPlan(input: {
  exam: TrialExamRecord | null | undefined;
  existingBlocks: StudyBlock[];
  referenceDate?: Date;
}): RemedialPlanSlot[] {
  const { exam, existingBlocks, referenceDate = new Date() } = input;
  if (!exam || !Array.isArray(exam.dersSonuclari) || exam.dersSonuclari.length === 0) {
    return [];
  }

  // En yüksek kayıp (yanlış + boş ağırlıklı, yoksa en düşük net) 3 dersi seç
  const ranked = [...exam.dersSonuclari]
    .map((row) => {
      const lostPoints = Math.max(0, (row.yanlis || 0) * 1.25 + (row.bos || 0));
      return {
        dersAdi: row.dersAdi?.trim() || 'Genel Tekrar',
        net: Number.isFinite(row.net) ? row.net : 0,
        yanlis: Math.max(0, row.yanlis || 0),
        bos: Math.max(0, row.bos || 0),
        lostPoints,
      };
    })
    .filter((r) => r.lostPoints > 0 || exam.dersSonuclari.length <= 3)
    .sort((a, b) => b.lostPoints - a.lostPoints || a.net - b.net)
    .slice(0, 3);

  if (ranked.length === 0) return [];

  const placed: RemedialPlanSlot[] = [];
  const tempBlocks = [...existingBlocks];

  ranked.forEach((subject, idx) => {
    const durationMin = subject.yanlis >= 5 ? 40 : 30;
    const dayOffset = idx + 1; // Yarın, ertesi gün, 3. gün
    let chosenStart: Date | null = null;

    for (let d = dayOffset; d <= dayOffset + 3 && !chosenStart; d += 1) {
      for (const hour of CANDIDATE_HOURS) {
        const candidate = new Date(
          referenceDate.getFullYear(),
          referenceDate.getMonth(),
          referenceDate.getDate() + d,
          hour,
          0,
          0,
          0
        );
        const startMs = candidate.getTime();
        const endMs = startMs + (durationMin + 10) * 60_000;
        if (!overlapsBlock(startMs, endMs, tempBlocks)) {
          chosenStart = candidate;
          break;
        }
      }
    }

    if (!chosenStart) {
      chosenStart = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() + dayOffset,
        18,
        30,
        0,
        0
      );
    }

    const reason =
      subject.yanlis > 0 && subject.bos > 0
        ? `${exam.sinavAdi} sınavında ${subject.yanlis} yanlış, ${subject.bos} boş.`
        : subject.yanlis > 0
          ? `${exam.sinavAdi} sınavında ${subject.yanlis} yanlış.`
          : `${exam.sinavAdi} sınavında ${subject.bos} boş.`;

    const slot: RemedialPlanSlot = {
      id: `rem-${exam.id}-${idx + 1}`,
      dersAdi: subject.dersAdi,
      konuNotu: `${exam.sinavAdi} Hafif Telafi (${subject.dersAdi})`,
      baslangicZamani: chosenStart.toISOString(),
      sureDk: durationMin,
      molaDk: 10,
      reason,
    };
    placed.push(slot);
    tempBlocks.push({
      blockId: -1000 - idx,
      userId: 0,
      dersAdi: slot.dersAdi,
      konuNotu: slot.konuNotu,
      baslangicZamani: slot.baslangicZamani,
      sureDk: slot.sureDk,
      molaDk: slot.molaDk,
      durum: 'bekliyor',
      kaynak: 'manuel',
    });
  });

  return placed;
}

export interface BurnoutSignalReport {
  level: 'calm' | 'watch' | 'elevated';
  signals: Array<{
    code: 'late_night' | 'missed_streak' | 'single_subject_load';
    title: string;
    detail: string;
  }>;
  studentMessage: string;
  parentMessage: string;
  shouldSuggestLighterTomorrow: boolean;
}

export function analyzeBurnoutSignals(input: {
  sessions: FocusSession[];
  blocks: StudyBlock[];
  now?: Date;
}): BurnoutSignalReport {
  const { sessions, blocks, now = new Date() } = input;
  const sevenDaysAgoMs = now.getTime() - 7 * 86_400_000;
  const recentSessions = sessions.filter((s) => {
    const t = new Date(s.bitisZamani || s.baslangicZamani).getTime();
    return Number.isFinite(t) && t >= sevenDaysAgoMs;
  });

  const signals: BurnoutSignalReport['signals'] = [];

  // 1) Gece geç saat (22:30+) oturumları
  const lateCount = recentSessions.filter((s) => {
    const d = new Date(s.bitisZamani || s.baslangicZamani);
    const min = d.getHours() * 60 + d.getMinutes();
    return min >= 22 * 60 + 30 || min < 4 * 60;
  }).length;
  if (lateCount >= 2) {
    signals.push({
      code: 'late_night',
      title: 'Geç saat çalışması arttı',
      detail: `Son 7 günde ${lateCount} oturum 22:30 sonrasında tamamlandı. Uyku kalitesi öğrenme verimini doğrudan etkiler.`,
    });
  }

  // 2) Art arda kaçırılan bloklar
  const pastBlocks = blocks
    .filter((b) => new Date(b.baslangicZamani).getTime() <= now.getTime())
    .sort((a, b) => new Date(b.baslangicZamani).getTime() - new Date(a.baslangicZamani).getTime());
  let missedStreak = 0;
  for (const blk of pastBlocks) {
    if (blk.durum === 'atlandi') missedStreak += 1;
    else if (blk.durum === 'tamamlandi' || blk.durum === 'kurtarildi') break;
  }
  if (missedStreak >= 3) {
    signals.push({
      code: 'missed_streak',
      title: 'Üst üste ertelenen bloklar var',
      detail: `Son ${missedStreak} çalışma bloğu tamamlanamadı. Planı küçültüp kolay bir başlangıç yapmak ivmeyi geri kazandırır.`,
    });
  }

  // 3) Tek derse aşırı yoğunlaşma (%60+ ve en az 180 dk)
  const totalMin = recentSessions.reduce((acc, s) => acc + Math.max(0, s.gerceklesenSure || 0), 0);
  if (totalMin >= 180) {
    const bySubj = new Map<string, number>();
    for (const s of recentSessions) {
      const key = (s.dersAdi || 'Diğer').trim() || 'Diğer';
      bySubj.set(key, (bySubj.get(key) ?? 0) + Math.max(0, s.gerceklesenSure || 0));
    }
    let topSubj = '';
    let topMin = 0;
    for (const [k, v] of bySubj.entries()) {
      if (v > topMin) {
        topSubj = k;
        topMin = v;
      }
    }
    const ratio = topMin / totalMin;
    if (ratio >= 0.6 && bySubj.size >= 1 && topMin >= 180) {
      signals.push({
        code: 'single_subject_load',
        title: `${topSubj} ağırlığı çok yükseldi`,
        detail: `Haftalık çalışmanın %${Math.round(ratio * 100)}'i tek derse toplandı; araya kısa farklı ders veya tekrar molaları eklemek zihinsel yorgunluğu azaltır.`,
      });
    }
  }

  if (signals.length === 0) {
    return {
      level: 'calm',
      signals: [],
      studentMessage: 'Haftalık çalışma ritmin dengeli görünüyor.',
      parentMessage: 'Öğrencinin haftalık temposu dengeli ve sürdürülebilir görünüyor.',
      shouldSuggestLighterTomorrow: false,
    };
  }

  const level: BurnoutSignalReport['level'] = signals.length >= 2 ? 'elevated' : 'watch';
  return {
    level,
    signals,
    studentMessage:
      level === 'elevated'
        ? 'Son günlerde tempo biraz yorucu olmuş olabilir. İstersen yarının bloklarını kısa ve hafif hale getirip dinlenme payı açalım.'
        : 'Küçük bir tempo ayarı iyi gelebilir. Mola ve uyku dengesini korumak verimini artırır.',
    parentMessage:
      level === 'elevated'
        ? 'Bu hafta yorgunluk belirtileri görünüyor; baskı kurmadan “bugün biraz daha erken dinlenmek ister misin?” gibi destekleyici bir cümle çok iyi gelebilir.'
        : 'Küçük bir denge hatırlatması ve kısa bir mola desteği öğrencinin odağını korumasına yardımcı olur.',
    shouldSuggestLighterTomorrow: true,
  };
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildParentMeetingOnePagerHtml(input: {
  studentName: string;
  className?: string;
  targetExam?: string;
  periodLabel?: string;
  weeklyAvgMinutes: number;
  completionRatePct: number;
  completedBlocks: number;
  totalBlocks: number;
  missedBlocks: number;
  examTrendLabel?: string;
  strengths: string[];
  growthAreas: string[];
  teacherNote?: string;
}): string {
  const safeName = escapeHtml(input.studentName || 'Öğrenci');
  const safeClass = escapeHtml(input.className || '—');
  const safeExam = escapeHtml(input.targetExam || 'Genel Sınav Hazırlığı');
  const safePeriod = escapeHtml(input.periodLabel || 'Son 4 Haftalık Özet');
  const safeTrend = escapeHtml(input.examTrendLabel || 'Düzenli takip devam ediyor');
  const safeNote = escapeHtml(
    input.teacherNote?.trim() ||
      'Kısa ve düzenli çalışma alışkanlığı ile dinlenme dengesinin birlikte desteklenmesi önerilir.'
  );
  const strengthItems = (input.strengths.length > 0 ? input.strengths : ['Düzenli katılım ve gelişim çabası'])
    .slice(0, 4)
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('');
  const growthItems = (input.growthAreas.length > 0 ? input.growthAreas : ['Haftalık tekrar bloklarını sabit tutma'])
    .slice(0, 4)
    .map((g) => `<li>${escapeHtml(g)}</li>`)
    .join('');
  const printedDate = escapeHtml(
    new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date())
  );

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>Veli Görüşme Özeti - ${safeName}</title>
<style>
  @page { size: A4 portrait; margin: 16mm; }
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #0f172a; line-height: 1.45; margin: 0; }
  header { border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  h1 { margin: 0; font-size: 20px; color: #0f172a; }
  .sub { font-size: 12px; color: #475569; margin-top: 4px; }
  .badge { font-size: 11px; color: #0369a1; background: #e0f2fe; padding: 4px 10px; border-radius: 6px; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
  .kpi .lbl { font-size: 11px; color: #64748b; }
  .kpi .val { font-size: 18px; font-weight: 700; margin-top: 2px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
  .box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .box h2 { margin: 0 0 8px 0; font-size: 13px; color: #0f172a; }
  ul { margin: 0; padding-left: 18px; font-size: 12px; color: #334155; }
  li { margin-bottom: 4px; }
  .note { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 12px 14px; font-size: 12px; color: #0c4a6e; }
  footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>Veli Görüşme Özet Kartı</h1>
      <div class="sub"><strong>${safeName}</strong> · Sınıf: ${safeClass} · Hedef: ${safeExam}</div>
    </div>
    <div class="badge">${safePeriod}</div>
  </header>
  <section class="grid">
    <div class="kpi"><div class="lbl">Haftalık Ort. Odak</div><div class="val">${Math.max(0, Math.round(input.weeklyAvgMinutes))} dk</div></div>
    <div class="kpi"><div class="lbl">Plan Tamamlama</div><div class="val">%${Math.max(0, Math.min(100, Math.round(input.completionRatePct)))}</div></div>
    <div class="kpi"><div class="lbl">Tamamlanan Blok</div><div class="val">${Math.max(0, input.completedBlocks)} / ${Math.max(0, input.totalBlocks)}</div></div>
    <div class="kpi"><div class="lbl">Ertelenen Blok</div><div class="val">${Math.max(0, input.missedBlocks)}</div></div>
  </section>
  <div class="box" style="margin-bottom:14px;">
    <h2>Deneme ve Gelişim Eğilimi</h2>
    <p style="margin:0;font-size:12px;color:#334155;">${safeTrend}</p>
  </div>
  <section class="cols">
    <div class="box">
      <h2>Güçlü Yönler</h2>
      <ul>${strengthItems}</ul>
    </div>
    <div class="box">
      <h2>Birlikte Desteklenebilecek Alanlar</h2>
      <ul>${growthItems}</ul>
    </div>
  </section>
  <section class="note">
    <strong>Öğretmen Destek Notu:</strong> ${safeNote}
  </section>
  <footer>
    <span>Bu rapor yalnızca akademik ritim özeti içerir; özel sohbet ve tarayıcı kayıtları paylaşılmaz.</span>
    <span>${printedDate}</span>
  </footer>
</body>
</html>`;
}
