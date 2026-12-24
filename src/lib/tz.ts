/**
 * Business-day boundaries in the company's timezone (default India, UTC+05:30, no DST).
 * Serverless hosts run in UTC, so "today" must NOT come from the server clock directly,
 * or the daily lead quota would reset at 5:30 AM IST. Override with APP_TZ_OFFSET_MINUTES.
 */
const DAY = 24 * 60 * 60 * 1000;

export function tzOffsetMs(): number {
  const n = Number(process.env.APP_TZ_OFFSET_MINUTES);
  return (Number.isFinite(n) && process.env.APP_TZ_OFFSET_MINUTES !== undefined && process.env.APP_TZ_OFFSET_MINUTES !== '' ? n : 330) * 60 * 1000;
}

/** Start (00:00 local) of the business day containing `at`, as a Date. */
export function startOfDay(at: Date = new Date()): Date {
  const off = tzOffsetMs();
  return new Date(Math.floor((at.getTime() + off) / DAY) * DAY - off);
}

/** Start of a 'YYYY-MM-DD' calendar day in the business timezone, or null if invalid. */
export function startOfDateString(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const t = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isNaN(t) ? null : new Date(t - tzOffsetMs());
}

/** Last millisecond of the business day that starts at `start`. */
export function endOfDay(start: Date): Date {
  return new Date(start.getTime() + DAY - 1);
}
