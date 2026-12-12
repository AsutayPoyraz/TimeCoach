// src/utils/navigation.ts
// Rol bazlı rota çözümleme ve kenar çubuğu (Sidebar) navigasyon yardımcıları.

import type { UserRole } from '../types/timecoach';

export type AppScreen =
  | 'planner'
  | 'exams'
  | 'review'
  | 'focus'
  | 'coach'
  | 'community'
  | 'parent_overview'
  | 'parent_approvals'
  | 'parent_announcements'
  | 'teacher_classes'
  | 'teacher_assignments'
  | 'teacher_analytics'
  | 'profile';

export type ParsedAppRoute =
  | { kind: 'root' }
  | { kind: 'login' }
  | { kind: 'screen'; path: string }
  | { kind: 'not_found'; path: string };

const KNOWN_PATHS = new Set<string>([
  '/program',
  '/denemeler',
  '/tekrar',
  '/odak',
  '/ai-koc',
  '/odalar',
  '/onaylar',
  '/duyurular',
  '/odevler',
  '/analiz',
  '/profil',
]);

export function normalizePathname(raw: string): string {
  const path = (raw || '/').split('?')[0].split('#')[0];
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1).toLocaleLowerCase('tr-TR');
  }
  return path.toLocaleLowerCase('tr-TR') || '/';
}

export function parseAppRoute(pathname: string): ParsedAppRoute {
  const norm = normalizePathname(pathname);
  if (norm === '/' || norm === '') return { kind: 'root' };
  if (norm === '/giris') return { kind: 'login' };
  if (KNOWN_PATHS.has(norm)) return { kind: 'screen', path: norm };
  return { kind: 'not_found', path: pathname };
}

export function getDefaultScreenForRole(role: UserRole): AppScreen {
  if (role === 'veli') return 'parent_overview';
  if (role === 'ogretmen') return 'teacher_classes';
  return 'planner';
}

export function getRouteForScreen(screen: AppScreen): string {
  switch (screen) {
    case 'planner':
    case 'parent_overview':
    case 'teacher_classes':
      return '/program';
    case 'exams':
      return '/denemeler';
    case 'review':
      return '/tekrar';
    case 'focus':
      return '/odak';
    case 'coach':
      return '/ai-koc';
    case 'community':
      return '/odalar';
    case 'parent_approvals':
      return '/onaylar';
    case 'parent_announcements':
      return '/duyurular';
    case 'teacher_assignments':
      return '/odevler';
    case 'teacher_analytics':
      return '/analiz';
    case 'profile':
      return '/profil';
  }
}

export function resolveScreenForPathAndRole(
  pathname: string,
  role: UserRole
): { screen: AppScreen; canonicalPath: string; redirected: boolean } {
  const norm = normalizePathname(pathname);

  if (norm === '/profil') {
    return { screen: 'profile', canonicalPath: '/profil', redirected: false };
  }

  if (role === 'ogrenci') {
    const map: Record<string, AppScreen> = {
      '/program': 'planner',
      '/denemeler': 'exams',
      '/tekrar': 'review',
      '/odak': 'focus',
      '/ai-koc': 'coach',
      '/odalar': 'community',
    };
    const matched = map[norm];
    if (matched) {
      return { screen: matched, canonicalPath: norm, redirected: false };
    }
    return { screen: 'planner', canonicalPath: '/program', redirected: true };
  }

  if (role === 'veli') {
    const map: Record<string, AppScreen> = {
      '/program': 'parent_overview',
      '/onaylar': 'parent_approvals',
      '/duyurular': 'parent_announcements',
    };
    const matched = map[norm];
    if (matched) {
      return { screen: matched, canonicalPath: norm, redirected: false };
    }
    return { screen: 'parent_overview', canonicalPath: '/program', redirected: true };
  }

  const teacherMap: Record<string, AppScreen> = {
    '/program': 'teacher_classes',
    '/odevler': 'teacher_assignments',
    '/analiz': 'teacher_analytics',
  };
  const matched = teacherMap[norm];
  if (matched) {
    return { screen: matched, canonicalPath: norm, redirected: false };
  }
  return { screen: 'teacher_classes', canonicalPath: '/program', redirected: true };
}

export function getRoleLabel(role: UserRole): string {
  if (role === 'veli') return 'Veli';
  if (role === 'ogretmen') return 'Öğretmen';
  return 'Öğrenci';
}
