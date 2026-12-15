// src/utils/notifications.ts
// Tüm roller için birleşik bildirim merkezi veri üreticisi ve okundu durumu yardımcıları.

import type {
  ClassGroupSummary,
  FocusApprovalRequest,
  ParentStudentSummary,
  ParentTeacherMessage,
  StudyBlock,
  UserRole,
} from '../types/timecoach';
import type { AppScreen } from './navigation';
import type { StorageLike } from './phase3Features';

export type UnifiedNotificationCategory =
  | 'upcoming_block'
  | 'announcement'
  | 'teacher_message'
  | 'focus_approval'
  | 'approval_decision';

export interface UnifiedNotificationItem {
  id: string;
  category: UnifiedNotificationCategory;
  categoryLabel: string;
  title: string;
  body: string;
  timestamp: string;
  targetScreen: AppScreen;
  targetCommunitySection?: 'rooms' | 'classes';
  urgent: boolean;
  isRead: boolean;
}

const READ_STORAGE_PREFIX = 'tc_unified_notif_read_v1_';

export function loadReadNotificationIds(
  storage: StorageLike | null | undefined,
  userKey: string
): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(`${READ_STORAGE_PREFIX}${userKey}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function saveReadNotificationIds(
  storage: StorageLike | null | undefined,
  userKey: string,
  ids: Set<string>
): void {
  if (!storage) return;
  try {
    const trimmed = Array.from(ids).slice(-120);
    storage.setItem(`${READ_STORAGE_PREFIX}${userKey}`, JSON.stringify(trimmed));
  } catch {
    // depolama kapalıysa yoksay
  }
}

export function buildUnifiedNotifications(params: {
  role: UserRole;
  userId: number;
  blocks: StudyBlock[];
  classGroups: ClassGroupSummary[];
  linkedStudents?: ParentStudentSummary[];
  parentTeacherMessages: ParentTeacherMessage[];
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory: FocusApprovalRequest[];
  readIds: Set<string>;
  now?: Date;
}): UnifiedNotificationItem[] {
  const {
    role,
    blocks,
    classGroups,
    linkedStudents = [],
    parentTeacherMessages,
    pendingFocusApprovals,
    approvalHistory,
    readIds,
    now = new Date(),
  } = params;

  const nowMs = now.getTime();
  const items: UnifiedNotificationItem[] = [];

  if (role === 'ogrenci') {
    // 1) 15 dakika içinde başlayacak yaklaşan çalışma blokları
    for (const blk of blocks) {
      if (blk.durum !== 'bekliyor') continue;
      const startMs = new Date(blk.baslangicZamani).getTime();
      if (!Number.isFinite(startMs)) continue;
      const diffMinutes = Math.round((startMs - nowMs) / 60_000);
      if (diffMinutes >= -5 && diffMinutes <= 15) {
        const id = `upcoming-block-${blk.blockId}-${blk.baslangicZamani.slice(0, 16)}`;
        const remainingLabel =
          diffMinutes <= 0
            ? 'Şimdi başlıyor'
            : `${diffMinutes} dk sonra başlıyor`;
        items.push({
          id,
          category: 'upcoming_block',
          categoryLabel: 'Yaklaşan Blok',
          title: `${blk.dersAdi} (${blk.sureDk} dk) · ${remainingLabel}`,
          body: blk.konuNotu || 'Odak oturumunu başlatmaya hazırlan.',
          timestamp: new Date(nowMs).toISOString(),
          targetScreen: 'planner',
          urgent: true,
          isRead: readIds.has(id),
        });
      }
    }

    // 2) Sınıf duyuruları
    for (const grp of classGroups) {
      for (const ann of grp.announcements ?? []) {
        const id = `announcement-${ann.duyuruId}`;
        items.push({
          id,
          category: 'announcement',
          categoryLabel: ann.oncelik === 'sinav_hatirlatma' ? 'Sınav Duyurusu' : 'Sınıf Duyurusu',
          title: `${grp.grupAdi} · ${ann.baslik}`,
          body: ann.icerik,
          timestamp: ann.createdAt,
          targetScreen: 'community',
          targetCommunitySection: 'classes',
          urgent: ann.oncelik === 'sinav_hatirlatma',
          isRead: readIds.has(id),
        });
      }
    }

    // 3) Veli odak onay kararları
    for (const dec of approvalHistory.slice(0, 6)) {
      const id = `decision-${dec.istekId}-${dec.durum}`;
      items.push({
        id,
        category: 'approval_decision',
        categoryLabel: 'Veli Onay Kararı',
        title: `${dec.dersAdi} oturumu ${dec.durum === 'onaylandi' ? 'onaylandı' : 'reddedildi'}`,
        body: dec.veliNotu || 'Veli değerlendirmesi güncellendi.',
        timestamp: dec.yanitlanmaZamani || dec.createdAt,
        targetScreen: 'focus',
        urgent: dec.durum === 'reddedildi',
        isRead: readIds.has(id),
      });
    }
  } else if (role === 'veli') {
    // 1) Bekleyen veli odak onay istekleri
    for (const req of pendingFocusApprovals) {
      if (req.durum !== 'bekliyor') continue;
      const id = `focus-approval-${req.istekId}`;
      items.push({
        id,
        category: 'focus_approval',
        categoryLabel: 'Odak Onay İsteği',
        title: `${req.ogrenciAdSoyad} · ${req.dersAdi} kapatma onayı`,
        body: `${req.gerceklesenSure}/${req.hedefSureDk} dk tamamlandı. ${req.kesintiNedeni || 'Onay bekleniyor.'}`,
        timestamp: req.createdAt,
        targetScreen: 'parent_approvals',
        urgent: true,
        isRead: readIds.has(id),
      });
    }

    // 2) Öğretmen mesajları
    for (const msg of parentTeacherMessages) {
      if (msg.gonderenRol !== 'ogretmen') continue;
      const id = `teacher-msg-${msg.mesajId}`;
      items.push({
        id,
        category: 'teacher_message',
        categoryLabel: 'Öğretmen Mesajı',
        title: msg.baslik ? `${msg.gonderenAdSoyad} · ${msg.baslik}` : msg.gonderenAdSoyad,
        body: msg.icerik,
        timestamp: msg.createdAt,
        targetScreen: 'parent_announcements',
        urgent: false,
        isRead: readIds.has(id),
      });
    }

    // 3) Bağlı öğrenci sınıf duyuruları
    for (const st of linkedStudents) {
      for (const ann of st.sinifDuyuruOzetleri ?? []) {
        const id = `parent-ann-${st.ogrenciUserId}-${ann.createdAt}-${ann.baslik}`;
        items.push({
          id,
          category: 'announcement',
          categoryLabel: ann.oncelik === 'sinav_hatirlatma' ? 'Sınav Hatırlatması' : 'Sınıf Duyurusu',
          title: `${st.adSoyad} · ${ann.baslik}`,
          body: ann.icerik,
          timestamp: ann.createdAt,
          targetScreen: 'parent_announcements',
          urgent: ann.oncelik === 'sinav_hatirlatma',
          isRead: readIds.has(id),
        });
      }
    }
  } else {
    // Öğretmen rolü: Velilerden gelen mesajlar ve sınıf duyuru/teslim hareketleri
    for (const msg of parentTeacherMessages) {
      const id = `teacher-inbox-${msg.mesajId}`;
      items.push({
        id,
        category: 'teacher_message',
        categoryLabel: msg.gonderenRol === 'veli' ? 'Veli Mesajı' : 'Gönderilen Mesaj',
        title: msg.baslik
          ? `${msg.gonderenAdSoyad} · ${msg.baslik}`
          : `${msg.gonderenAdSoyad}${msg.ogrenciAdSoyad ? ` (${msg.ogrenciAdSoyad})` : ''}`,
        body: msg.icerik,
        timestamp: msg.createdAt,
        targetScreen: 'teacher_messages',
        urgent: msg.gonderenRol === 'veli',
        isRead: readIds.has(id),
      });
    }

    for (const grp of classGroups) {
      for (const ann of grp.announcements ?? []) {
        const id = `teacher-ann-${ann.duyuruId}`;
        items.push({
          id,
          category: 'announcement',
          categoryLabel: 'Sınıf Duyurusu',
          title: `${grp.grupAdi} · ${ann.baslik}`,
          body: ann.icerik,
          timestamp: ann.createdAt,
          targetScreen: 'teacher_announcements',
          urgent: false,
          isRead: readIds.has(id),
        });
      }
    }
  }

  return items.sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return b.timestamp.localeCompare(a.timestamp);
  });
}
