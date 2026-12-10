// src/utils/timeFormat.ts
// Uygulama genelinde locale'den bağımsız 24 saat (HH:mm) biçimlendirme ve 5 dakikalık zaman dilimi yardımcıları.

const TR_TIME_24H = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const TR_TIME_SEC_24H = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const TR_DATE_TIME_24H = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * 00:00 ile 23:55 arası 5 dakikalık adımlarla tüm 24 saatlik dilimleri üretir (288 seçenek).
 */
export function buildTimeSlots24h(stepMinutes = 5): string[] {
  const safeStep = Math.max(1, Math.min(60, Math.round(stepMinutes)));
  const slots: string[] = [];
  for (let total = 0; total < 24 * 60; total += safeStep) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return slots;
}

export const TIME_SLOTS_24H_5M: readonly string[] = buildTimeSlots24h(5);

/**
 * Herhangi bir saat dizesini güvenli 24 saatlik HH:mm biçimine normalleştirir (AM/PM asla üretmez).
 */
export function normalizeTime24h(raw: string | null | undefined, fallback = '17:00'): string {
  const cleanFallback = /^\d{2}:\d{2}$/.test(fallback) ? fallback : '17:00';
  if (typeof raw !== 'string') return cleanFallback;
  const trimmed = raw.trim();

  // Doğrudan HH:mm veya H:mm
  const direct = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (direct) {
    const h = Number(direct[1]);
    const m = Number(direct[2]);
    if (Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Olası 12s AM/PM girdilerini de güvenli biçimde 24 saate çevir
  const ampm = /^(\d{1,2}):(\d{2})\s*(AM|PM|ÖÖ|ÖS)$/i.exec(trimmed);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2]);
    const marker = ampm[3].toUpperCase();
    if (Number.isInteger(h) && Number.isInteger(m) && h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if ((marker === 'PM' || marker === 'ÖS') && h < 12) h += 12;
      if ((marker === 'AM' || marker === 'ÖÖ') && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  return cleanFallback;
}

export function getTimeOptionsWithValue(currentValue: string): string[] {
  const normalized = normalizeTime24h(currentValue);
  if (TIME_SLOTS_24H_5M.includes(normalized)) {
    return [...TIME_SLOTS_24H_5M];
  }
  return [...TIME_SLOTS_24H_5M, normalized].sort();
}

export function formatTime24h(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '00:00';
  return TR_TIME_24H.format(d);
}

export function formatTimeWithSeconds24h(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '00:00:00';
  return TR_TIME_SEC_24H.format(d);
}

const TR_DATE_SHORT = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
});

export function formatDate24h(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return TR_DATE_SHORT.format(d);
}

export function formatDateTime24h(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '00:00';
  return TR_DATE_TIME_24H.format(d);
}
