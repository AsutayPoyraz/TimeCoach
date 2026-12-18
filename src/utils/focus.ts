// src/utils/focus.ts
// AŞAMA 4: Web Odak Modu için saf zamanlayıcı ve dikkat dağıtıcı site kontrol fonksiyonları.

/**
 * Kalan saniyeyi "MM:SS" formatında döndürür.
 */
export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Kullanıcının girdiği veya simüle ettiği adresin dikkat dağıtıcı site listesinde olup olmadığını kontrol eder.
 */
export function matchesDistractionSite(inputUrlOrName: string, blockedList: string[]): string | null {
  const normalizedInput = inputUrlOrName.trim().toLowerCase();
  if (!normalizedInput) {
    return null;
  }

  for (const item of blockedList) {
    const cleanTarget = item
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

    if (!cleanTarget) {
      continue;
    }

    const baseName = cleanTarget.split('.')[0];
    if (
      normalizedInput.includes(cleanTarget) ||
      (baseName.length >= 3 && normalizedInput.includes(baseName))
    ) {
      return cleanTarget;
    }
  }

  return null;
}

/**
 * Odak oturumu bittiğinde veritabanına kaydedilecek özet metrikleri hesaplar.
 */
export function calculateSessionOutcome(params: {
  targetMinutes: number;
  elapsedSeconds: number;
  distractionCount: number;
  earlyStopReason?: string | null;
}): {
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  completed: boolean;
} {
  const safeSeconds = Math.max(0, Math.round(params.elapsedSeconds));
  const targetSeconds = Math.max(60, params.targetMinutes * 60);
  const completed = !params.earlyStopReason && safeSeconds >= targetSeconds * 0.8;

  // En az 1 saniye çalışıldıysa ve 1 dakikadan azsa test akışı için dakika hesabını düzgün yuvarla
  const actualMinutes =
    safeSeconds === 0 ? 0 : Math.max(1, Math.round(safeSeconds / 60));

  return {
    hedefSureDk: params.targetMinutes,
    gerceklesenSure: actualMinutes,
    gerceklesenSaniye: safeSeconds,
    engellenenUygulamaSayisi: Math.max(0, Math.round(params.distractionCount)),
    kesintiNedeni: params.earlyStopReason?.trim() || null,
    completed,
  };
}

export function getMinimumCompletionElapsedSeconds(targetMinutes: number): number {
  const targetSeconds = Math.max(60, Math.round(targetMinutes * 60));
  return Math.min(60, Math.max(15, Math.round(targetSeconds * 0.25)));
}

export function canCompleteFocusSession(params: {
  targetMinutes: number;
  elapsedSeconds: number;
  timeoutApprovalIstekId?: number;
}): { allowed: boolean; minRequiredSeconds: number; message?: string } {
  if (params.timeoutApprovalIstekId !== undefined) {
    return { allowed: true, minRequiredSeconds: 0 };
  }
  const minRequiredSeconds = getMinimumCompletionElapsedSeconds(params.targetMinutes);
  if (params.elapsedSeconds >= minRequiredSeconds) {
    return { allowed: true, minRequiredSeconds };
  }
  return {
    allowed: false,
    minRequiredSeconds,
    message: `Oturumu tamamlamak için en az ${minRequiredSeconds} saniye odaklanmalısın. Daha erken çıkmak için "Erken Bitir" seçeneğini kullan.`,
  };
}
