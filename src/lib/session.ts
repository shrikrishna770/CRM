import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { UserService } from '@/services/userService';
import { User, UserRole } from '@/types';

/**
 * Server-side identity. The browser holds a signed, httpOnly cookie that only contains the user id;
 * role and name are always re-read from the database, so a client can never claim to be an admin.
 */
export const SESSION_COOKIE = 'crm_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET environment variable is required in production');
  }
  return 'dev-only-insecure-session-secret';
}

const hmac = (payload: string) => crypto.createHmac('sha256', secret()).update(payload).digest('hex');

export function createSessionToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `${userId}.${exp}`;
  return `${payload}.${hmac(payload)}`;
}

export function setSessionCookie(res: NextResponse, userId: string) {
  res.cookies.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function verifyToken(token: string | null): string | null {
  if (!token) return null;
  const idx = token.lastIndexOf('.');
  if (idx < 0) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = hmac(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const [userId, exp] = payload.split('.');
  if (!userId || Number(exp) < Math.floor(Date.now() / 1000)) return null;
  return userId;
}

export async function getSessionUser(request: Request): Promise<User | null> {
  const userId = verifyToken(readCookie(request, SESSION_COOKIE));
  if (!userId) return null;
  const users = await UserService.getUsers();
  const user = users.find((u) => u.id === userId);
  if (!user || user.role === 'pending') return null;
  return user;
}

type Auth = { user: User; error?: undefined } | { user?: undefined; error: NextResponse };

/** Returns the signed-in user, or a ready-made 401/403 response. Optionally restrict to roles. */
export async function requireUser(request: Request, roles?: UserRole[]): Promise<Auth> {
  const user = await getSessionUser(request);
  if (!user) {
    return { error: NextResponse.json({ message: 'Not signed in. Please log in again.' }, { status: 401 }) };
  }
  if (roles && !roles.includes(user.role)) {
    return { error: NextResponse.json({ message: 'Access Denied: your role cannot do this.' }, { status: 403 }) };
  }
  return { user };
}
