// src/hooks/useStudyReminders.ts
// Faz 4 (5.5): Tarayıcı Notification API + PWA Service Worker tabanlı,
// çalışma bloğundan 15 dk önce enerji durumuna duyarlı yargılamayan Nudge hatırlatıcıları.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExamCalendarEvent, MistakeCard, StudyBlock } from '../types/timecoach';
import { isMistakeReviewDue, toYmdLocal } from '../utils/academicFeatures';
import { buildEnergyAwareNudgeCopy } from '../utils/phase4Features';
import {
  DEFAULT_PUSH_PREFS,
  PUSH_PREFS_STORAGE_KEY,
  type PushNotificationPrefs,
  isWithinQuietHours,
  normalizePushPrefs,
} from '../utils/qualitySuite';
import { PUSH_PREFS_UPDATED_EVENT } from '../utils/powerSuiteSync';

const REMINDER_ENABLED_KEY = 'timecoach_study_reminders_enabled_v1';
const REMINDER_SENT_KEY = 'timecoach_study_reminders_sent_v1';

function readSentKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(REMINDER_SENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeSentKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(keys).slice(-80);
    window.localStorage.setItem(REMINDER_SENT_KEY, JSON.stringify(arr));
  } catch {
    // localStorage doluysa yoksay
  }
}

async function showBrowserOrSwNotification(
  title: string,
  body: string,
  tag: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    } catch {
      // SW yoksa doğrudan Notification API yedeğine düş
    }
  }

  try {
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Bildirim oluşturulamazsa sessizce geç
  }
}

export function useStudyReminders(params: {
  blocks: StudyBlock[];
  mistakeCards: MistakeCard[];
  examEvents: ExamCalendarEvent[];
  enabledForRole: boolean;
}) {
  const { blocks, mistakeCards, examEvents, enabledForRole } = params;
  const isSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    isSupported ? window.Notification.permission : 'denied'
  );
  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(REMINDER_ENABLED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pushPrefs, setPushPrefs] = useState<PushNotificationPrefs>(() => {
    if (typeof window === 'undefined') return DEFAULT_PUSH_PREFS;
    try {
      const raw = window.localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
      return raw ? normalizePushPrefs(JSON.parse(raw)) : DEFAULT_PUSH_PREFS;
    } catch {
      return DEFAULT_PUSH_PREFS;
    }
  });

  useEffect(() => {
    const syncPrefs = () => {
      try {
        const raw = window.localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
        setPushPrefs(raw ? normalizePushPrefs(JSON.parse(raw)) : DEFAULT_PUSH_PREFS);
      } catch {
        // yoksay
      }
    };
    window.addEventListener(PUSH_PREFS_UPDATED_EVENT, syncPrefs);
    window.addEventListener('storage', syncPrefs);
    return () => {
      window.removeEventListener(PUSH_PREFS_UPDATED_EVENT, syncPrefs);
      window.removeEventListener('storage', syncPrefs);
    };
  }, []);

  const dueSummary = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const todayYmd = toYmdLocal(now);
    const windowMin = pushPrefs.blockReminderMinutes || 15;

    const upcomingSoonBlocks = blocks.filter((b) => {
      if (b.durum !== 'bekliyor') return false;
      const diffMin = (new Date(b.baslangicZamani).getTime() - nowMs) / 60000;
      return diffMin > 0 && diffMin <= windowMin;
    });

    const nextPendingBlockToday =
      blocks
        .filter(
          (b) =>
            b.durum === 'bekliyor' &&
            toYmdLocal(new Date(b.baslangicZamani)) === todayYmd
        )
        .sort(
          (a, b) =>
            new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
        )[0] ??
      blocks.find((b) => b.durum === 'bekliyor') ??
      null;

    const previewNudge = nextPendingBlockToday
      ? buildEnergyAwareNudgeCopy({
          block: nextPendingBlockToday,
          minutesUntilStart: Math.max(
            1,
            Math.min(
              15,
              Math.round(
                (new Date(nextPendingBlockToday.baslangicZamani).getTime() - nowMs) / 60000
              ) || 15
            )
          ),
        })
      : null;

    const dueMistakes = mistakeCards.filter((c) => isMistakeReviewDue(c, now));

    const urgentExams = examEvents.filter((ev) => {
      const diffDays = Math.round(
        (new Date(`${ev.tarih}T12:00:00`).getTime() -
          new Date(`${todayYmd}T12:00:00`).getTime()) /
          86_400_000
      );
      return diffDays >= 0 && diffDays <= 1;
    });

    return {
      upcomingSoonBlocks,
      dueMistakes,
      urgentExams,
      previewNudge,
      totalAlertsCount:
        upcomingSoonBlocks.length + dueMistakes.length + urgentExams.length,
    };
  }, [blocks, mistakeCards, examEvents, pushPrefs.blockReminderMinutes]);

  const sendNotificationOnce = useCallback(
    (dedupKey: string, title: string, body: string) => {
      if (!isSupported || window.Notification.permission !== 'granted') return;
      const sent = readSentKeys();
      if (sent.has(dedupKey)) return;
      void showBrowserOrSwNotification(title, body, dedupKey);
      sent.add(dedupKey);
      writeSentKeys(sent);
    },
    [isSupported]
  );

  const checkAndNotify = useCallback(() => {
    if (!enabledForRole || !enabled || !isSupported) return;
    if (window.Notification.permission !== 'granted') return;

    if (!pushPrefs.enabled || isWithinQuietHours(new Date(), pushPrefs)) return;

    const todayYmd = toYmdLocal(new Date());
    const nowMs = Date.now();

    for (const blk of dueSummary.upcomingSoonBlocks) {
      const minsLeft = Math.max(
        1,
        Math.round((new Date(blk.baslangicZamani).getTime() - nowMs) / 60000)
      );
      const copy = buildEnergyAwareNudgeCopy({
        block: blk,
        minutesUntilStart: minsLeft,
      });
      sendNotificationOnce(
        `block-${blk.blockId}-${todayYmd}`,
        copy.title,
        copy.body
      );
    }

    if (dueSummary.dueMistakes.length > 0) {
      sendNotificationOnce(
        `mistakes-${todayYmd}`,
        'Yanlış Kutusu 3-7-21 Tekrarı',
        `Bugün kısa bir gözden geçirme bekleyen ${dueSummary.dueMistakes.length} soru kartın var; sadece 1 tanesiyle başlamak bile harika olur.`
      );
    }

    for (const ex of dueSummary.urgentExams) {
      sendNotificationOnce(
        `exam-${ex.id}-${todayYmd}`,
        `Yaklaşan Sınav: ${ex.baslik}`,
        `${ex.dersAdi} için sakin bir tekrar zamanı (${ex.tarih}).`
      );
    }
  }, [dueSummary, enabled, enabledForRole, isSupported, pushPrefs, sendNotificationOnce]);

  useEffect(() => {
    if (!enabledForRole || !enabled) return;
    checkAndNotify();
    const timer = window.setInterval(checkAndNotify, 60_000);
    return () => window.clearInterval(timer);
  }, [checkAndNotify, enabled, enabledForRole]);

  const setReminderEnabledSafe = (value: boolean) => {
    try {
      window.localStorage.setItem(REMINDER_ENABLED_KEY, String(value));
    } catch {
      // yoksay
    }
  };

  const toggleReminders = useCallback(async () => {
    if (!isSupported) return { ok: false, reason: 'Tarayıcı masaüstü bildirimlerini desteklemiyor; uygulama içi akıllı hatırlatma bandı aktif kalır.' };
    if (enabled) {
      setEnabled(false);
      setReminderEnabledSafe(false);
      return { ok: true, enabled: false };
    }

    let perm = window.Notification.permission;
    if (perm === 'default') {
      perm = await window.Notification.requestPermission();
      setPermission(perm);
    }
    if (perm !== 'granted') {
      setEnabled(false);
      setReminderEnabledSafe(false);
      return {
        ok: false,
        reason:
          'Tarayıcı bildirim izni verilmedi. Tarayıcı adres çubuğundan izin verebilir veya uygulama içi akıllı hatırlatma kartını kullanabilirsin.',
      };
    }

    setEnabled(true);
    setReminderEnabledSafe(true);
    return { ok: true, enabled: true };
  }, [enabled, isSupported]);

  const sendSampleNudgeNow = useCallback(async () => {
    if (!dueSummary.previewNudge) {
      return { ok: false, message: 'Önizlenecek bekleyen çalışma bloğu bulunamadı.' };
    }
    if (isSupported && window.Notification.permission === 'granted') {
      await showBrowserOrSwNotification(
        dueSummary.previewNudge.title,
        dueSummary.previewNudge.body,
        `nudge-sample-${Date.now()}`
      );
    }
    return {
      ok: true,
      message: `${dueSummary.previewNudge.title}: ${dueSummary.previewNudge.body}`,
    };
  }, [dueSummary.previewNudge, isSupported]);

  return {
    isSupported,
    permission,
    remindersEnabled: enabled && permission === 'granted',
    dueSummary,
    toggleReminders,
    sendSampleNudgeNow,
  };
}
