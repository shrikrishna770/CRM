import { NextResponse } from 'next/server';
import { LeadService } from '@/services/leadService';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (auth.error) return auth.error;
    const { user } = auth;

    const sp = new URL(request.url).searchParams;
    let assignee = sp.get('assignee') || undefined; // user id | 'unassigned'
    // Sales reps only ever see the leads assigned to them.
    if (user.role === 'sales_rep') assignee = user.id;

    const result = await LeadService.queryLeads({
      status: sp.get('status') || undefined,
      assignee,
      search: sp.get('q') || undefined,
      page: Number(sp.get('page')) || 1,
      pageSize: Number(sp.get('pageSize')) || 25,
    });
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to fetch leads' }, { status: 500 });
  }
}
