// src/utils/gradingValidation.ts
// Öğretmen teslim notlandırma ve geri bildirim doğrulama yardımcıları.

export type GradeValidationResult =
  | {
      ok: true;
      notPuan: string;
      ogretmenGeriBildirimi: string;
      numericScore: number;
    }
  | {
      ok: false;
      field: 'grade' | 'feedback';
      error: string;
    };

/**
 * Öğretmen puanlama formunda boş puan/geri bildirim ve geçersiz aralıkları engeller.
 * Geçerli puan formatları: `0–100` arası tam sayı (ör. "85") veya `^\d{1,3}/100$` (ör. "85/100").
 */
export function validateTeacherGradeInput(
  rawGrade: string | null | undefined,
  rawFeedback: string | null | undefined
): GradeValidationResult {
  const grade = (rawGrade ?? '').trim();
  const feedback = (rawFeedback ?? '').trim();

  if (!grade) {
    return {
      ok: false,
      field: 'grade',
      error: 'Puan alanı boş bırakılamaz. Lütfen 0–100 arasında bir puan girin.',
    };
  }

  const match = /^(\d{1,3})(?:\/100)?$/.exec(grade);
  if (!match) {
    return {
      ok: false,
      field: 'grade',
      error: 'Geçersiz puan formatı. 0–100 arası sayı veya "85/100" formatında girin.',
    };
  }

  const numericScore = Number(match[1]);
  if (!Number.isInteger(numericScore) || numericScore < 0 || numericScore > 100) {
    return {
      ok: false,
      field: 'grade',
      error: 'Puan değeri 0 ile 100 arasında olmalıdır.',
    };
  }

  if (!feedback) {
    return {
      ok: false,
      field: 'feedback',
      error: 'Geri bildirim alanı boş bırakılamaz. Öğrenciye değerlendirme notu yazın.',
    };
  }

  return {
    ok: true,
    notPuan: grade,
    ogretmenGeriBildirimi: feedback,
    numericScore,
  };
}
