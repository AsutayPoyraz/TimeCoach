// src/utils/formValidation.ts
// Faz 2 (2.2 & 2.5): Kimlik doğrulama ve sınıf/ödev/duyuru formları için tutarlı istemci doğrulamaları.

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

export function validateForgotPasswordPrefill(email: string): ValidationResult {
  if (!email.trim()) {
    return {
      ok: false,
      error: 'Şifre sıfırlama için önce e-posta adresinizi girin.',
    };
  }
  return { ok: true };
}

export function validateClassGroupInput(grupAdi: string): ValidationResult {
  const trimmed = grupAdi.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Sınıf grubu adı zorunludur.',
    };
  }
  if (trimmed.length < 2) {
    return {
      ok: false,
      error: 'Sınıf grubu adı en az 2 karakter olmalıdır.',
    };
  }
  return { ok: true };
}

export function validateJoinGroupCodeInput(davetKodu: string): ValidationResult {
  if (!davetKodu.trim()) {
    return {
      ok: false,
      error: 'Lütfen öğretmeninden aldığın sınıf davet kodunu gir.',
    };
  }
  return { ok: true };
}

export function validateAssignmentInput(params: {
  grupId?: number | null;
  baslik: string;
}): ValidationResult {
  if (!params.grupId || params.grupId <= 0) {
    return {
      ok: false,
      error: 'Ödev atamak için önce bir hedef sınıf grubu seçmelisin.',
    };
  }
  if (!params.baslik.trim()) {
    return {
      ok: false,
      error: 'Ödev veya test başlığı zorunludur.',
    };
  }
  if (params.baslik.trim().length < 2) {
    return {
      ok: false,
      error: 'Ödev başlığı en az 2 karakter olmalıdır.',
    };
  }
  return { ok: true };
}

export function validateAnnouncementInput(params: {
  grupId?: number | null;
  baslik: string;
  icerik: string;
}): ValidationResult {
  if (!params.grupId || params.grupId <= 0) {
    return {
      ok: false,
      error: 'Duyuru yayınlamak için önce bir sınıf grubu seçmelisin.',
    };
  }
  if (params.baslik.trim().length < 2 || params.icerik.trim().length < 2) {
    return {
      ok: false,
      error: 'Duyuru başlığı, içeriği ve sınıf grubu seçimi zorunludur.',
    };
  }
  return { ok: true };
}
