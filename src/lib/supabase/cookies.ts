import type { CookieOptions } from '@supabase/ssr';

/**
 * Sessões Supabase ficam em cookies httpOnly. O browser só recebe um access token
 * de curta duração para o canal Realtime através de /api/auth/token.
 */
export const authCookieOptions: CookieOptions = {
  path: '/',
  sameSite: 'lax',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 400 * 24 * 60 * 60
};
