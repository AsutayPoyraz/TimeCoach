// src/middleware/auth.ts
// Tüm veritabanı rotalarını koruyan Supabase Access Token doğrulama katmanı.

import type { Request, Response, NextFunction } from 'express';
import {
  verifySupabaseAccessToken,
  type VerifiedSupabaseUser,
} from '../lib/supabase-admin.ts';

export interface AuthRequest extends Request {
  user?: VerifiedSupabaseUser;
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

  const token = authHeader.split('Bearer ')[1];
  try {
    const verifiedUser = await verifySupabaseAccessToken(token);
    req.user = verifiedUser;
    next();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error ?? '');
    console.error('Supabase token verification failed:', detail);
    if (detail === 'SUPABASE_CONFIG_MISSING') {
      res.status(500).json({
        error: 'Sunucu Supabase bağlantı ayarları (SUPABASE_URL / ANON_KEY) eksik.',
      });
      return;
    }
    res.status(401).json({
      error: detail
        ? `Yetkisiz erişim: Geçersiz veya süresi dolmuş oturum (${detail}).`
        : 'Yetkisiz erişim: Geçersiz veya süresi dolmuş oturum.',
    });
  }
};
