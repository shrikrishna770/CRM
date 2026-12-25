import { NextResponse } from 'next/server';
import { ReportService } from '@/services/reportService';
import { requireUser } from '@/lib/session';
import { startOfDay, startOfDateString, endOfDay } from '@/lib/tz';

export const dynamic = 'force-dynamic';

// GET /api/reports/performance?from=YYYY-MM-DD&to=YYYY-MM-DD  (defaults to today)
// Admin/manager see every employee; a sales rep only sees their own numbers.
export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;

    const sp = new URL(request.url).searchParams;
    const todayStart = startOfDay();
    const from = sp.get('from') ? startOfDateString(sp.get('from')!) : todayStart;
    const toDay = sp.get('to') ? startOfDateString(sp.get('to')!) : todayStart;
    if (!from || !toDay || toDay < from) return NextResponse.json({ message: 'Invalid date range' }, { status: 400 });
    if (toDay.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ message: 'Date range too large (max 1 year)' }, { status: 400 });
    }
    const to = endOfDay(toDay);

    const rows = await ReportService.getPerformance(
      from.toISOString(),
      to.toISOString(),
      user.role === 'sales_rep' ? user.id : undefined
    );
    return NextResponse.json({ from: from.toISOString(), to: to.toISOString(), employees: rows });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to build report' }, { status: 500 });
  }
}
