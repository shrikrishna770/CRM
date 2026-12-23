import { NextResponse } from 'next/server';
import { ReportService } from '@/services/reportService';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

// GET /api/reports/performance?from=YYYY-MM-DD&to=YYYY-MM-DD  (defaults to today)
// Admin/manager see every employee; a sales rep only sees their own numbers.
export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;

    const sp = new URL(request.url).searchParams;
    const today = new Date();
    const dayStart = (d: string | null, fallback: Date) => {
      const x = d ? new Date(`${d}T00:00:00`) : new Date(fallback);
      if (isNaN(x.getTime())) return null;
      x.setHours(0, 0, 0, 0);
      return x;
    };
    const from = dayStart(sp.get('from'), today);
    const toDay = dayStart(sp.get('to'), today);
    if (!from || !toDay) return NextResponse.json({ message: 'Invalid date' }, { status: 400 });
    const to = new Date(toDay);
    to.setHours(23, 59, 59, 999);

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
