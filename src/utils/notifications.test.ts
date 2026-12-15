import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedNotifications,
  loadReadNotificationIds,
  saveReadNotificationIds,
} from './notifications';

test('buildUnifiedNotifications aggregates role-specific alerts including upcoming blocks <=15m', () => {
  const now = new Date('2026-12-15T14:00:00.000Z');
  const soonIso = new Date('2026-12-15T14:10:00.000Z').toISOString();
  const farIso = new Date('2026-12-15T16:00:00.000Z').toISOString();

  const studentItems = buildUnifiedNotifications({
    role: 'ogrenci',
    userId: 1,
    blocks: [
      {
        blockId: 1,
        userId: 1,
        dersAdi: 'Geometri',
        konuNotu: 'Üçgenler tekrar',
        baslangicZamani: soonIso,
        sureDk: 50,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
      {
        blockId: 2,
        userId: 1,
        dersAdi: 'Kimya',
        konuNotu: 'Gazlar',
        baslangicZamani: farIso,
        sureDk: 50,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
    ],
    classGroups: [
      {
        grupId: 801,
        ogretmenUserId: 9,
        ogretmenAdSoyad: 'Ahmet Kaya',
        grupAdi: '11-A YKS',
        davetKodu: 'SNF-11A',
        uyeSayisi: 5,
        createdAt: '2026-12-14T10:00:00.000Z',
        assignments: [],
        announcements: [
          {
            duyuruId: 10,
            grupId: 801,
            yazarAdSoyad: 'Ahmet Kaya',
            baslik: 'Deneme Duyurusu',
            icerik: 'Yarın 10:00 deneme var.',
            oncelik: 'sinav_hatirlatma',
            pinned: true,
            createdAt: '2026-12-14T12:00:00.000Z',
          },
        ],
      },
    ],
    parentTeacherMessages: [],
    pendingFocusApprovals: [],
    approvalHistory: [],
    readIds: new Set(),
    now,
  });

  assert.equal(studentItems.length, 2);
  assert.equal(studentItems[0].category, 'upcoming_block');
  assert.match(studentItems[0].title, /Geometri.*10 dk sonra başlıyor/);

  const parentItems = buildUnifiedNotifications({
    role: 'veli',
    userId: 2,
    blocks: [],
    classGroups: [],
    parentTeacherMessages: [
      {
        mesajId: 1,
        gonderenRol: 'ogretmen',
        gonderenAdSoyad: 'Ahmet Kaya',
        ogrenciUserId: 1,
        ogrenciAdSoyad: 'Deniz Yılmaz',
        baslik: 'Türev',
        icerik: 'Bugün çok iyi çalıştı.',
        createdAt: '2026-12-15T12:00:00.000Z',
      },
    ],
    pendingFocusApprovals: [
      {
        istekId: 501,
        ogrenciUserId: 1,
        ogrenciAdSoyad: 'Deniz Yılmaz',
        blockId: 10,
        dersAdi: 'Matematik',
        hedefSureDk: 50,
        gerceklesenSure: 25,
        gerceklesenSaniye: 1500,
        engellenenUygulamaSayisi: 0,
        kesintiNedeni: 'Mola',
        markCompleted: false,
        durum: 'bekliyor',
        veliNotu: null,
        createdAt: '2026-12-15T13:55:00.000Z',
      },
    ],
    approvalHistory: [],
    readIds: new Set(['focus-approval-501']),
    now,
  });

  assert.equal(parentItems.length, 2);
  assert.equal(parentItems[0].category, 'teacher_message');
  assert.equal(parentItems[0].isRead, false);
  assert.equal(parentItems[1].isRead, true);
});

test('loadReadNotificationIds and saveReadNotificationIds persist across storage calls', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  saveReadNotificationIds(mockStorage, 'veli-1', new Set(['a', 'b']));
  const loaded = loadReadNotificationIds(mockStorage, 'veli-1');
  assert.equal(loaded.has('a'), true);
  assert.equal(loaded.has('b'), true);
});
