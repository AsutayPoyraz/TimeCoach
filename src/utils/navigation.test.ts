// src/utils/navigation.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultScreenForRole,
  getRoleLabel,
  getRouteForScreen,
  normalizePathname,
  parseAppRoute,
  resolveScreenForPathAndRole,
} from './navigation';

test('normalizePathname cleans trailing slashes and queries', () => {
  assert.equal(normalizePathname('/denemeler/?x=1'), '/denemeler');
  assert.equal(normalizePathname('/TEKRAR/'), '/tekrar');
  assert.equal(normalizePathname('/'), '/');
});

test('parseAppRoute distinguishes known screens, login, root, and 404', () => {
  assert.deepEqual(parseAppRoute('/'), { kind: 'root' });
  assert.deepEqual(parseAppRoute('/giris'), { kind: 'login' });
  assert.deepEqual(parseAppRoute('/denemeler'), { kind: 'screen', path: '/denemeler' });
  assert.deepEqual(parseAppRoute('/tekrar'), { kind: 'screen', path: '/tekrar' });
  assert.deepEqual(parseAppRoute('/onaylar'), { kind: 'screen', path: '/onaylar' });
  assert.deepEqual(parseAppRoute('/analiz'), { kind: 'screen', path: '/analiz' });
  assert.deepEqual(parseAppRoute('/kurum'), {
    kind: 'not_found',
    path: '/kurum',
  });
  assert.deepEqual(parseAppRoute('/bilinmeyen-rota'), {
    kind: 'not_found',
    path: '/bilinmeyen-rota',
  });
});

test('resolveScreenForPathAndRole maps student routes and isolates parent/teacher routes', () => {
  assert.deepEqual(resolveScreenForPathAndRole('/denemeler', 'ogrenci'), {
    screen: 'exams',
    canonicalPath: '/denemeler',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/tekrar', 'ogrenci'), {
    screen: 'review',
    canonicalPath: '/tekrar',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/analiz', 'ogrenci'), {
    screen: 'planner',
    canonicalPath: '/program',
    redirected: true,
  });
});

test('resolveScreenForPathAndRole maps parent 6 screens + profile and blocks cross-role paths', () => {
  assert.deepEqual(resolveScreenForPathAndRole('/program', 'veli'), {
    screen: 'parent_overview',
    canonicalPath: '/program',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/veli-program', 'veli'), {
    screen: 'parent_schedule',
    canonicalPath: '/veli-program',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/veli-akademik', 'veli'), {
    screen: 'parent_academic',
    canonicalPath: '/veli-akademik',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/onaylar', 'veli'), {
    screen: 'parent_approvals',
    canonicalPath: '/onaylar',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/sozlesme', 'veli'), {
    screen: 'parent_contract',
    canonicalPath: '/sozlesme',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/duyurular', 'veli'), {
    screen: 'parent_announcements',
    canonicalPath: '/duyurular',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/profil', 'veli'), {
    screen: 'profile',
    canonicalPath: '/profil',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/odak', 'veli'), {
    screen: 'parent_overview',
    canonicalPath: '/program',
    redirected: true,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/mudahale', 'veli'), {
    screen: 'parent_overview',
    canonicalPath: '/program',
    redirected: true,
  });
});

test('resolveScreenForPathAndRole maps teacher 6 screens + profile and blocks cross-role paths', () => {
  assert.deepEqual(resolveScreenForPathAndRole('/program', 'ogretmen'), {
    screen: 'teacher_classes',
    canonicalPath: '/program',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/odevler', 'ogretmen'), {
    screen: 'teacher_assignments',
    canonicalPath: '/odevler',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/sinif-duyuru', 'ogretmen'), {
    screen: 'teacher_announcements',
    canonicalPath: '/sinif-duyuru',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/analiz', 'ogretmen'), {
    screen: 'teacher_analytics',
    canonicalPath: '/analiz',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/mudahale', 'ogretmen'), {
    screen: 'teacher_intervention',
    canonicalPath: '/mudahale',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/mesajlar', 'ogretmen'), {
    screen: 'teacher_messages',
    canonicalPath: '/mesajlar',
    redirected: false,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/denemeler', 'ogretmen'), {
    screen: 'teacher_classes',
    canonicalPath: '/program',
    redirected: true,
  });
  assert.deepEqual(resolveScreenForPathAndRole('/sozlesme', 'ogretmen'), {
    screen: 'teacher_classes',
    canonicalPath: '/program',
    redirected: true,
  });
});

test('getRouteForScreen, getDefaultScreenForRole, and getRoleLabel stay consistent', () => {
  assert.equal(getDefaultScreenForRole('ogrenci'), 'planner');
  assert.equal(getDefaultScreenForRole('veli'), 'parent_overview');
  assert.equal(getDefaultScreenForRole('ogretmen'), 'teacher_classes');
  assert.equal(getRouteForScreen('exams'), '/denemeler');
  assert.equal(getRouteForScreen('parent_schedule'), '/veli-program');
  assert.equal(getRouteForScreen('parent_academic'), '/veli-akademik');
  assert.equal(getRouteForScreen('parent_approvals'), '/onaylar');
  assert.equal(getRouteForScreen('parent_contract'), '/sozlesme');
  assert.equal(getRouteForScreen('teacher_announcements'), '/sinif-duyuru');
  assert.equal(getRouteForScreen('teacher_analytics'), '/analiz');
  assert.equal(getRouteForScreen('teacher_intervention'), '/mudahale');
  assert.equal(getRouteForScreen('teacher_messages'), '/mesajlar');
  assert.equal(getRoleLabel('ogretmen'), 'Öğretmen');
});
