import { NextResponse } from 'next/server';
import { clearSessionCookie, revokeSession } from '@/lib/session';

export async function POST(request: Request) {
  try {
    await revokeSession(request);
  } catch (err) {
    console.error('Failed to revoke session on logout', err);
  }
  const res = NextResponse.json({ message: 'Logged out' });
  clearSessionCookie(res);
  return res;
}
