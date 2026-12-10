import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertRoleAccess,
  buildKvkkExportPayload,
  canAccessCapability,
  getAllowedCapabilities,
  maskEmailAddress,
  maskPhoneNumber,
  sanitizePublicErrorMessage,
} from './security';
import type { UserProfile } from '../types/timecoach';

const SAMPLE_PROFILE: UserProfile = {
  id: 42,
  uid: 'uid-42',
  email: 'deniz@okul.edu.tr',
  adSoyad: 'Deniz Yılmaz',
  rol: 'ogrenci',
  telefon: '05321234567',
  sinifDuzeyi: '11. Sınıf',
  hedefSinav: 'YKS (TYT + AYT)',
  gunlukHedefDk: 150,
  oturumSuresiDk: 50,
  molaSuresiDk: 10,
  odakSesiTercihi: 'yagmur',
  abonelikTipi: 'ucretsiz',
  kvkkOnayTarihi: '2026-10-01T10:00:00.000Z',
  haftalikMusaitlik: null,
};

test('RBAC isolates student, parent, and teacher capabilities strictly', () => {
  assert.equal(canAccessCapability('ogrenci', 'planner:write'), true);
  assert.equal(canAccessCapability('ogrenci', 'coach:live_voice'), true);
  assert.equal(canAccessCapability('ogrenci', 'teacher:pilot_stats'), false);
  assert.equal(canAccessCapability('ogrenci', 'parent:approvals_resolve'), false);

  assert.equal(canAccessCapability('veli', 'parent:approvals_resolve'), true);
  assert.equal(canAccessCapability('veli', 'planner:write'), false);
  assert.equal(canAccessCapability('veli', 'coach:chat'), false);

  assert.equal(canAccessCapability('ogretmen', 'teacher:pilot_stats'), true);
  assert.equal(canAccessCapability('ogretmen', 'groups:teacher_manage'), true);
  assert.equal(canAccessCapability('ogretmen', 'parent:redeem_code'), false);

  assert.equal(canAccessCapability('unknown', 'planner:read'), false);
  assert.ok(getAllowedCapabilities('ogrenci').includes('account:self_service'));
});

test('assertRoleAccess rejects unauthorized roles with Turkish explanation', () => {
  assert.deepEqual(assertRoleAccess('ogrenci', ['ogrenci']), { ok: true });
  const denied = assertRoleAccess('veli', ['ogrenci']);
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.match(denied.message, /öğrenci/i);
  }
});

test('KVKK masking hides sensitive parts of email and phone numbers', () => {
  assert.equal(maskEmailAddress('selin.yilmaz@example.com'), 'se****@example.com');
  assert.equal(maskEmailAddress('a@b.com'), 'a*@b.com');
  assert.equal(maskPhoneNumber('0532 123 45 67'), '05** *** ** 67');
  assert.equal(maskPhoneNumber(null), null);
});

test('buildKvkkExportPayload excludes raw secrets and masks parent email & student phone', () => {
  const payload = buildKvkkExportPayload({
    profile: SAMPLE_PROFILE,
    blocks: [],
    sessions: [],
    coachLogs: [],
    apiConnections: [
      {
        baglantiId: 1,
        saglayici: 'gemini',
        seciliModel: 'gemini-2.5-flash',
        maskeliAnahtar: '••••a9f2',
        aktifMi: true,
        // Even if extra secret property sneaks in at runtime, exporter drops it
        ...({ sifreliApiAnahtari: 'secret-encrypted-blob', apiKey: 'AIzaSecret123' } as Record<
          string,
          unknown
        >),
      },
    ],
    approvedParents: [
      {
        baglantiId: 10,
        veliAdSoyad: 'Selin Yılmaz',
        veliEmail: 'selin.yilmaz@example.com',
        olusturulmaTarihi: '2026-10-01T12:00:00.000Z',
      },
    ],
    exportedAt: '2026-10-02T09:00:00.000Z',
  });

  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes('secret-encrypted-blob'), false);
  assert.equal(serialized.includes('AIzaSecret123'), false);
  assert.equal(serialized.includes('05321234567'), false);
  assert.equal(serialized.includes('selin.yilmaz@example.com'), false);

  assert.equal(payload.profil.telefonMaskeli, '05** *** ** 67');
  assert.equal(payload.veliBaglantilari?.[0].veliEmailMaskeli, 'se****@example.com');
  assert.equal(payload.kvkkBildirimi.kvkkOnayTarihi, '2026-10-01T10:00:00.000Z');
  assert.equal(payload.aiSaglayiciBaglantilari[0].maskeliAnahtar, '••••a9f2');
});

test('sanitizePublicErrorMessage strips internal database or token details', () => {
  assert.equal(
    sanitizePublicErrorMessage(new Error('invalid JWT signature from postgres'), 'Yetkisiz işlem.'),
    'Yetkisiz işlem.'
  );
  assert.equal(
    sanitizePublicErrorMessage(new Error('Ders adı zorunludur.'), 'Genel hata.'),
    'Ders adı zorunludur.'
  );
});
