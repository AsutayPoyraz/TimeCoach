// src/utils/security.ts
// KVKK veri minimizasyonu, PII maskeleme, şeffaf dışa aktarım ve RBAC yetki matrisi.

import type {
  ApiConnectionInfo,
  CoachLog,
  FocusSession,
  StudyBlock,
  UserProfile,
  UserRole,
} from '../types/timecoach';

export type AppCapability =
  | 'planner:read'
  | 'planner:write'
  | 'focus:session'
  | 'focus:approval_request'
  | 'coach:chat'
  | 'coach:live_voice'
  | 'student:parent_links'
  | 'rooms:access'
  | 'groups:student_join_submit'
  | 'groups:teacher_manage'
  | 'teacher:pilot_stats'
  | 'parent:students_read'
  | 'parent:approvals_resolve'
  | 'parent:redeem_code'
  | 'account:self_service';

const ROLE_CAPABILITIES: Record<UserRole, ReadonlySet<AppCapability>> = {
  ogrenci: new Set<AppCapability>([
    'planner:read',
    'planner:write',
    'focus:session',
    'focus:approval_request',
    'coach:chat',
    'coach:live_voice',
    'student:parent_links',
    'rooms:access',
    'groups:student_join_submit',
    'account:self_service',
  ]),
  veli: new Set<AppCapability>([
    'parent:students_read',
    'parent:approvals_resolve',
    'parent:redeem_code',
    'account:self_service',
  ]),
  ogretmen: new Set<AppCapability>([
    'groups:teacher_manage',
    'teacher:pilot_stats',
    'account:self_service',
  ]),
};

export function canAccessCapability(
  role: UserRole | string | null | undefined,
  capability: AppCapability
): boolean {
  if (role !== 'ogrenci' && role !== 'veli' && role !== 'ogretmen') {
    return false;
  }
  return ROLE_CAPABILITIES[role].has(capability);
}

export function getAllowedCapabilities(role: UserRole): AppCapability[] {
  return Array.from(ROLE_CAPABILITIES[role]);
}

export function assertRoleAccess(
  role: UserRole | string | null | undefined,
  allowedRoles: readonly UserRole[]
): { ok: true } | { ok: false; message: string } {
  if (role !== 'ogrenci' && role !== 'veli' && role !== 'ogretmen') {
    return { ok: false, message: 'Geçersiz kullanıcı rolü.' };
  }
  if (!allowedRoles.includes(role)) {
    const roleLabels: Record<UserRole, string> = {
      ogrenci: 'öğrenci',
      veli: 'veli',
      ogretmen: 'öğretmen',
    };
    const requiredText = allowedRoles.map((r) => roleLabels[r]).join(' veya ');
    return {
      ok: false,
      message: `Bu işlem yalnızca ${requiredText} hesapları için yetkilendirilmiştir.`,
    };
  }
  return { ok: true };
}

export function maskEmailAddress(email: string | null | undefined): string {
  if (!email || typeof email !== 'string') return '';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (!domain) return '***';
  const visibleLocal =
    local.length <= 2 ? `${local[0]}*` : `${local.slice(0, 2)}${'*'.repeat(Math.min(4, local.length - 2))}`;
  return `${visibleLocal}@${domain}`;
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone || typeof phone !== 'string') return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `${digits.slice(0, 2)}** *** ** ${digits.slice(-2)}`;
}

export function sanitizePublicErrorMessage(raw: unknown, fallback: string): string {
  const msg = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : '';
  if (!msg) return fallback;
  const lower = msg.toLowerCase();
  if (
    lower.includes('postgres') ||
    lower.includes('drizzle') ||
    lower.includes('econnrefused') ||
    lower.includes('jwt') ||
    lower.includes('bearer ') ||
    lower.includes('select ') ||
    lower.includes('insert into') ||
    lower.includes('password') ||
    lower.includes('api_key') ||
    lower.includes('apikey')
  ) {
    return fallback;
  }
  return msg.slice(0, 240);
}

export const KVKK_DISCLOSURE_ITEMS: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Veri Sorumlusu ve İşleme Amacı',
    detail:
      'TimeCoach AI, yalnızca haftalık ders çalışma planlaması, odak oturumu takibi, veli onay akışı ve sınıf içi ödev değerlendirme hizmetlerini sunmak için profil ve çalışma verilerini işler.',
  },
  {
    title: 'Rol Bazlı Mahremiyet Sınırları',
    detail:
      'Veliler yalnızca 6 haneli tek kullanımlık kod ile eşleşen öğrencinin çalışma blok özetini ve odak onaylarını görür; AI Koç sohbetleri paylaşılmaz. Öğretmenler yalnızca kendi sınıf grubu ödev teslimlerini görür.',
  },
  {
    title: 'API Anahtarları ve Geçici Medya Güvenliği',
    detail:
      'Bağlanan AI sağlayıcı anahtarları sunucuda AES-256-GCM ile şifrelenerek saklanır; odak modunda sorulan soru görselleri ve PDF dosyaları yalnızca bellekte işlenir ve kalıcı depolanmaz.',
  },
  {
    title: '6698 Sayılı KVKK Madde 11 Hakları',
    detail:
      'Profilim bölümünden kişisel verilerinizi JSON formatında indirebilir, bağlı veli erişimlerini tek tıkla sonlandırabilir veya hesabınızı ve ilişkili tüm verilerinizi kalıcı olarak silebilirsiniz.',
  },
];

export interface KvkkExportPayload {
  kvkkBildirimi: {
    kanun: string;
    disaAktarimTarihi: string;
    rol: UserRole;
    kvkkOnayTarihi: string | null;
  };
  profil: {
    id: number;
    adSoyad: string;
    email: string;
    telefonMaskeli: string | null;
    rol: UserRole;
    sinifDuzeyi: string;
    hedefSinav: string;
    gunlukHedefDk: number;
    oturumSuresiDk: number;
    molaSuresiDk: number;
    odakSesiTercihi: string;
    abonelikTipi: string;
    haftalikMusaitlik: UserProfile['haftalikMusaitlik'];
  };
  calismaBloklari: StudyBlock[];
  odakOturumlari: FocusSession[];
  aiKocKayitlari: CoachLog[];
  aiSaglayiciBaglantilari: Array<{
    baglantiId: number;
    saglayici: string;
    seciliModel: string | null;
    maskeliAnahtar: string;
    aktifMi: boolean;
  }>;
  veliBaglantilari?: Array<{
    baglantiId: number;
    veliAdSoyad: string;
    veliEmailMaskeli: string;
    olusturulmaTarihi: string;
  }>;
}

export function buildKvkkExportPayload(params: {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  coachLogs: CoachLog[];
  apiConnections: ApiConnectionInfo[];
  approvedParents?: Array<{
    baglantiId: number;
    veliAdSoyad: string;
    veliEmail: string;
    olusturulmaTarihi: string;
  }>;
  exportedAt?: string;
}): KvkkExportPayload {
  const { profile } = params;
  return {
    kvkkBildirimi: {
      kanun: '6698 Sayılı KVKK Madde 11 Kapsamında Kişisel Veri Dışa Aktarımı',
      disaAktarimTarihi: params.exportedAt ?? new Date().toISOString(),
      rol: profile.rol,
      kvkkOnayTarihi: profile.kvkkOnayTarihi ?? null,
    },
    profil: {
      id: profile.id,
      adSoyad: profile.adSoyad,
      email: profile.email,
      telefonMaskeli: maskPhoneNumber(profile.telefon),
      rol: profile.rol,
      sinifDuzeyi: profile.sinifDuzeyi,
      hedefSinav: profile.hedefSinav,
      gunlukHedefDk: profile.gunlukHedefDk,
      oturumSuresiDk: profile.oturumSuresiDk,
      molaSuresiDk: profile.molaSuresiDk,
      odakSesiTercihi: profile.odakSesiTercihi,
      abonelikTipi: profile.abonelikTipi,
      haftalikMusaitlik: profile.haftalikMusaitlik,
    },
    calismaBloklari: params.blocks,
    odakOturumlari: params.sessions,
    aiKocKayitlari: params.coachLogs,
    aiSaglayiciBaglantilari: params.apiConnections.map((conn) => ({
      baglantiId: conn.baglantiId,
      saglayici: conn.saglayici,
      seciliModel: conn.seciliModel,
      maskeliAnahtar: conn.maskeliAnahtar,
      aktifMi: conn.aktifMi,
    })),
    ...(params.approvedParents
      ? {
          veliBaglantilari: params.approvedParents.map((p) => ({
            baglantiId: p.baglantiId,
            veliAdSoyad: p.veliAdSoyad,
            veliEmailMaskeli: maskEmailAddress(p.veliEmail),
            olusturulmaTarihi: p.olusturulmaTarihi,
          })),
        }
      : {}),
  };
}
