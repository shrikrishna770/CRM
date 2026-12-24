import { DEAL_STAGES, USER_ROLES } from '@/lib/constants';

export const LEAD_STATUSES = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
export const FOLLOW_UP_STATUSES = ['Pending', 'Scheduled', 'Completed', 'No Answer', 'Needs Reschedule'];
export const ROLE_IDS: string[] = USER_ROLES.map((r) => r.id);
export const DEAL_STAGE_IDS: string[] = DEAL_STAGES.map((s) => s.id);

/** Fields an admin may edit on a lead (nothing else - e.g. id, createdAt, assignment - can be written via PUT). */
const LEAD_EDITABLE = [
  'companyName', 'userName', 'email', 'phoneNumber', 'services', 'leadStatus',
  'leadAssignDate', 'lastFollowDate', 'followUpStatus', 'remark',
] as const;

const MAX_TEXT = 2000;

/** Returns { value } with only allowed, validated fields, or { error }. */
export function validateLeadUpdate(
  data: Record<string, any>,
  allowed: readonly string[] = LEAD_EDITABLE
): { value: Record<string, any>; error?: undefined } | { value?: undefined; error: string } {
  const out: Record<string, any> = {};
  for (const key of allowed) {
    if (data[key] === undefined) continue;
    const v = data[key];
    if (key === 'services') {
      if (!Array.isArray(v) || v.some((s) => typeof s !== 'string' || s.length > 200) || v.length > 50) {
        return { error: 'services must be a list of short strings' };
      }
    } else if (typeof v !== 'string' || v.length > MAX_TEXT) {
      return { error: `${key} must be text up to ${MAX_TEXT} characters` };
    }
    if (key === 'leadStatus' && !LEAD_STATUSES.includes(String(v))) return { error: `Invalid leadStatus "${v}"` };
    if (key === 'followUpStatus' && !FOLLOW_UP_STATUSES.includes(String(v))) return { error: `Invalid followUpStatus "${v}"` };
    out[key] = v;
  }
  return { value: out };
}

export { LEAD_EDITABLE };
