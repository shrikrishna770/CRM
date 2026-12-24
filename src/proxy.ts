import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Optimistic page guard: visitors without a valid, unexpired signed session cookie are sent to /login
 * before any page (and its server-rendered data) is produced. The real authorization (user still
 * exists, role) is re-checked on the server in each API route / server component.
 * API routes are excluded: they return 401 JSON themselves.
 */
const COOKIE = 'crm_session';
const PUBLIC_PAGES = ['/login', '/register'];

async function hasValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const secret = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-only-insecure-session-secret');
  if (!secret) return false;
  const idx = token.lastIndexOf('.');
  if (idx < 0) return false;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const [, exp] = payload.split('.');
  if (!exp || Number(exp) < Math.floor(Date.now() / 1000)) return false;

  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expected = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PAGES.includes(pathname)) return NextResponse.next();
  if (await hasValidSession(request.cookies.get(COOKIE)?.value)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  // everything except API routes, Next internals and static files
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
