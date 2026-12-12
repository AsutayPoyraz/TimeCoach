// src/utils/fileReaderRetry.ts
// Dosya okuma doğrulama, hata yakalama ve okunamayan dosyaları yeniden deneme yardımcıları.

export interface FileValidationRule {
  allowedMimeTypes?: readonly string[];
  allowedMimePrefixes?: readonly string[];
  maxBytes: number;
  invalidTypeMessage?: string;
  oversizeMessage: string;
}

export interface FileValidationResult {
  ok: boolean;
  error?: string;
}

export interface RetryableFileReadFailure {
  file: File;
  fileName: string;
  message: string;
}

export function validatePickedFile(
  file: Pick<File, 'type' | 'size'>,
  rule: FileValidationRule
): FileValidationResult {
  const mime = (file.type || '').toLowerCase();
  const hasMimeRestriction =
    Boolean(rule.allowedMimeTypes?.length) || Boolean(rule.allowedMimePrefixes?.length);

  if (hasMimeRestriction) {
    const exactMatch = rule.allowedMimeTypes?.some((t) => t.toLowerCase() === mime) ?? false;
    const prefixMatch =
      rule.allowedMimePrefixes?.some((p) => mime.startsWith(p.toLowerCase())) ?? false;
    if (!exactMatch && !prefixMatch) {
      return {
        ok: false,
        error:
          rule.invalidTypeMessage ?? 'Desteklenmeyen dosya türü. Lütfen geçerli bir dosya seçin.',
      };
    }
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: 'Seçilen dosya boş veya okunamıyor. Lütfen geçerli bir dosya seçin.',
    };
  }

  if (file.size > rule.maxBytes) {
    return {
      ok: false,
      error: rule.oversizeMessage,
    };
  }

  return { ok: true };
}

export function parseSafeDataUrlResult(rawResult: unknown): {
  ok: boolean;
  dataUrl?: string;
  error?: string;
} {
  if (typeof rawResult !== 'string' || !rawResult.startsWith('data:')) {
    return {
      ok: false,
      error: 'Dosya içeriği okunamadı veya bozuk. Tekrar deneyebilirsiniz.',
    };
  }
  const commaIdx = rawResult.indexOf(',');
  if (commaIdx < 0 || commaIdx === rawResult.length - 1) {
    return {
      ok: false,
      error: 'Dosya verisi eksik okundu. Lütfen tekrar deneyin.',
    };
  }
  return { ok: true, dataUrl: rawResult };
}

export function readFileAsDataUrlWithRetry(
  file: File,
  callbacks: {
    onSuccess: (dataUrl: string) => void;
    onFailure: (failure: RetryableFileReadFailure) => void;
  },
  createReader: () => FileReader = () => new FileReader()
): void {
  try {
    const reader = createReader();
    reader.onload = () => {
      const parsed = parseSafeDataUrlResult(reader.result);
      if (!parsed.ok || !parsed.dataUrl) {
        callbacks.onFailure({
          file,
          fileName: file.name,
          message: `${file.name} okunamadı. Tekrar deneyebilirsiniz.`,
        });
        return;
      }
      callbacks.onSuccess(parsed.dataUrl);
    };
    reader.onerror = () => {
      callbacks.onFailure({
        file,
        fileName: file.name,
        message: `${file.name} okunurken hata oluştu. Tekrar deneyebilirsiniz.`,
      });
    };
    reader.onabort = () => {
      callbacks.onFailure({
        file,
        fileName: file.name,
        message: `${file.name} okuması yarıda kesildi. Tekrar deneyebilirsiniz.`,
      });
    };
    reader.readAsDataURL(file);
  } catch {
    callbacks.onFailure({
      file,
      fileName: file.name,
      message: `${file.name} okunamadı. Tekrar deneyebilirsiniz.`,
    });
  }
}
