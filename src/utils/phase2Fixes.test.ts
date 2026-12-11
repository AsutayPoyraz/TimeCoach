import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAnnouncementInput,
  validateAssignmentInput,
  validateClassGroupInput,
  validateForgotPasswordPrefill,
  validateJoinGroupCodeInput,
} from './formValidation';

describe('Faz 2 — Form Doğrulama ve Şifremi Unuttum Korumaları', () => {
  it('2.2: Şifremi Unuttum boş e-postada açık uyarı mesajı döner', () => {
    const emptyRes = validateForgotPasswordPrefill('');
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.error, 'Şifre sıfırlama için önce e-posta adresinizi girin.');

    const spaceRes = validateForgotPasswordPrefill('   ');
    assert.equal(spaceRes.ok, false);

    const validRes = validateForgotPasswordPrefill('test@test.com');
    assert.equal(validRes.ok, true);
  });

  it('2.5: Sınıf oluşturma formu boş ve tek karakterli girişleri reddeder', () => {
    const emptyRes = validateClassGroupInput('');
    assert.equal(emptyRes.ok, false);
    assert.match(emptyRes.error ?? '', /zorunludur/i);

    const shortRes = validateClassGroupInput('A');
    assert.equal(shortRes.ok, false);
    assert.match(shortRes.error ?? '', /en az 2 karakter/i);

    assert.equal(validateClassGroupInput('12-B Sayısal').ok, true);
  });

  it('2.5: Ödev atama formu eksik sınıf grubu ve boş başlıkta uyarı verir', () => {
    const noGroup = validateAssignmentInput({ grupId: 0, baslik: 'Türev Testi' });
    assert.equal(noGroup.ok, false);

    const emptyTitle = validateAssignmentInput({ grupId: 1, baslik: '  ' });
    assert.equal(emptyTitle.ok, false);
    assert.match(emptyTitle.error ?? '', /zorunludur/i);

    const valid = validateAssignmentInput({ grupId: 1, baslik: 'TYT Problem Kampı' });
    assert.equal(valid.ok, true);
  });

  it('2.5: Duyuru ve Sınıfa Katıl formları boş girişte tutarlı hata döner', () => {
    const badAnn = validateAnnouncementInput({ grupId: 1, baslik: ' ', icerik: 'İçerik' });
    assert.equal(badAnn.ok, false);
    assert.match(badAnn.error ?? '', /zorunludur/i);

    const okAnn = validateAnnouncementInput({
      grupId: 1,
      baslik: 'Cuma Denemesi',
      icerik: 'Saat 10:00 sınıfta olun.',
    });
    assert.equal(okAnn.ok, true);

    assert.equal(validateJoinGroupCodeInput('  ').ok, false);
    assert.equal(validateJoinGroupCodeInput('SNF-DEMO11').ok, true);
  });
});
