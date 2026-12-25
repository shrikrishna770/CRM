/**
 * The super admin is always kept as an admin and can never be demoted.
 * Set SUPER_ADMIN_EMAIL to change it; the default keeps existing deployments working.
 */
export const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'shrikrishna24@navgurukul.org').trim().toLowerCase();
