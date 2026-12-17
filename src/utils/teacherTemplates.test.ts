import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSharedDemoWorld, projectTeacherPilotStats } from './crossRoleSync';
import {
  DEFAULT_TEACHER_TEMPLATES,
  addTeacherTemplate,
  deleteTeacherTemplate,
  loadTeacherTemplates,
} from './teacherTemplates';

test('teacher template library seeds defaults and supports add + delete persistence', () => {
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

  const initial = loadTeacherTemplates(mockStorage);
  assert.equal(initial.length, DEFAULT_TEACHER_TEMPLATES.length);

  const afterAdd = addTeacherTemplate(
    {
      kind: 'assignment',
      name: 'Özel Kimya Gazlar Ödevi',
      title: 'Gazlar 15 Soru',
      description: 'İdeal gaz denkleminden 15 soru çözün.',
    },
    mockStorage
  );
  assert.equal(afterAdd.length, DEFAULT_TEACHER_TEMPLATES.length + 1);
  assert.equal(afterAdd[0].name, 'Özel Kimya Gazlar Ödevi');

  const addedId = afterAdd[0].id;
  const afterDelete = deleteTeacherTemplate(addedId, mockStorage);
  assert.equal(afterDelete.length, DEFAULT_TEACHER_TEMPLATES.length);
  assert.equal(
    loadTeacherTemplates(mockStorage).some((t) => t.id === addedId),
    false
  );
});

test('#27 projectTeacherPilotStats counts sessions per subject consistently without inflating block completion counts', () => {
  const world = createInitialSharedDemoWorld();
  const studentId = world.studentProfile.id;
  world.studentBlocks = [
    {
      blockId: 1001,
      userId: studentId,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: '2026-12-10T16:00:00.000Z',
      sureDk: 50,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 1002,
      userId: studentId,
      dersAdi: 'Matematik',
      konuNotu: 'İntegral',
      baslangicZamani: '2026-12-11T16:00:00.000Z',
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
  ];
  // Aynı blok için 2 ayrı odak oturumu kaydı
  world.studentSessions = [
    {
      sessionId: 5001,
      userId: studentId,
      blockId: 1001,
      dersAdi: 'Matematik',
      hedefSureDk: 50,
      gerceklesenSure: 50,
      gerceklesenSaniye: 3000,
      molaVerilenDk: 0,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: '2026-12-10T16:00:00.000Z',
      bitisZamani: '2026-12-10T16:50:00.000Z',
    },
    {
      sessionId: 5002,
      userId: studentId,
      blockId: 1001,
      dersAdi: 'Matematik',
      hedefSureDk: 50,
      gerceklesenSure: 45,
      gerceklesenSaniye: 2700,
      molaVerilenDk: 0,
      engellenenUygulamaSayisi: 1,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: '2026-12-10T17:10:00.000Z',
      bitisZamani: '2026-12-10T17:55:00.000Z',
    },
  ];
  world.peerProfiles = {};
  world.classGroups = [
    {
      sinifId: 1,
      ogretmenUserId: 901,
      sinifAdi: 'Test Sınıfı',
      katilimKodu: 'TST123',
      createdAt: '2026-12-01T10:00:00.000Z',
      ogrenciSayisi: 1,
      uyeler: [
        {
          userId: studentId,
          adSoyad: world.studentProfile.adSoyad,
          sinifDuzeyi: world.studentProfile.sinifDuzeyi,
          hedefSinav: world.studentProfile.hedefSinav,
        },
      ],
    },
  ];

  const stats = projectTeacherPilotStats(world);
  const mathRow = stats.dersDagilimi.find((d) => d.dersAdi === 'Matematik');
  assert.ok(mathRow);
  // Önceki hatada blk.durum==='tamamlandi' ve session ikisi birden sayılıp 3 çıkıyordu; doğrusu 2 oturumdur
  assert.equal(mathRow.tamamlananSayisi, 2);
  assert.equal(stats.toplamTamamlananOturum, 2);
});

