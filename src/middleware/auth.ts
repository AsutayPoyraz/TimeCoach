// src/middleware/auth.ts
// Tüm veritabanı rotalarını koruyan Supabase Access Token doğrulama katmanı.

import type { Request, Response, NextFunction } from 'express';
import {
  verifySupabaseAccessToken,
  type VerifiedSupabaseUser,
} from '../lib/supabase-admin.ts';
import { assertRoleAccess } from '../utils/security.ts';
import type { UserRole } from '../types/timecoach.ts';

export interface AuthRequest extends Request {
  user?: VerifiedSupabaseUser;
}

export function enforceRole(
  role: string | null | undefined,
  allowedRoles: readonly UserRole[],
  res: Response
): boolean {
  const verdict = assertRoleAccess(role, allowedRoles);
  if (!verdict.ok) {
    res.status(403).json({ error: verdict.message });
    return false;
  }
  return true;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Yetkisiz erişim: Oturum jetonu eksik.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Yetkisiz erişim: Oturum jetonu eksik.' });
    return;
  }

  try {
    const verifiedUser = await verifySupabaseAccessToken(token);
    req.user = verifiedUser;
    next();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error ?? '');
    if (detail === 'SUPABASE_CONFIG_MISSING') {
      res.status(500).json({
        error: 'Sunucu kimlik doğrulama yapılandırması eksik.',
      });
      return;
    }
    res.status(401).json({
      error: 'Yetkisiz erişim: Geçersiz veya süresi dolmuş oturum.',
    });
  }
};
