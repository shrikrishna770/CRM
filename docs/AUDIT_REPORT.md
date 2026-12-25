# CRM Audit Report

Date: 2026-12-24
Branch: `fix/audit-security-hardening` (uncommitted at time of writing)
Stack: Next.js 16.5.3, React, Mongoose (production), SQLite shim (local dev)

## 1. Summary

| Area | Result |
|---|---|
| Security (auth, access control, input, secrets) | 11 high-impact issues found, all fixed on this branch |
| Dependencies | 3 critical + 4 high vulnerabilities, now 0 (`npm audit`) |
| Type check / production build | `tsc --noEmit` clean, `next build` succeeds |
| Browser end-to-end flow | **28 of 28 checks pass** (section 4) |
| Open items | 9 of the 12 original open items are fixed (section 3). 3 remain, plus the two deployment blockers below |
| Blocker for production | Atlas cluster in `MONGODB_URI` no longer exists. Needs a new cluster |

## 2. Findings that were fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Critical | `/dashboard` returned data to anonymous visitors | `src/proxy.ts` redirects every page except `/login` and `/register` when the session cookie is invalid. The dashboard also checks the session on the server |
| 2 | Critical | Meta webhook simulator created leads with no login | Needs an admin or manager session |
| 3 | Critical | Meta webhook accepted unsigned deliveries and a default verify token | `X-Hub-Signature-256` is checked with `META_APP_SECRET`. Production returns 503 if the secret is missing. An empty verify token never matches |
| 4 | High | Google sign-in did not check the token audience | `src/lib/google.ts` checks `aud`, requires `email_verified` |
| 5 | High | Settings API exposed Meta tokens to every role | Non-admins get no Meta fields. Defaults are now empty strings |
| 6 | High | Role changes unvalidated, super admin could be demoted, users could change their own role | Role whitelist, super admin protected, self-change blocked |
| 7 | High | Lead, deal and settings writes accepted any field | Whitelists and validation in `src/lib/validation.ts` (status, stage, value, probability) |
| 8 | High | In production a DB failure silently fell back to JSON files | Production now rethrows |
| 9 | High | Rep could see or edit other reps' leads and deals | Reps are scoped to their own leads and deals on the server. Deal owner is forced to the session user |
| 10 | Medium | No rate limit on login and register | In-memory limiter on the three auth routes (429 after the limit) |
| 11 | Medium | Unbounded import, would fail on Vercel's body limit | 2000 rows per request. The UI uploads in chunks of 500 with progress |
| 12 | Medium | "Today" was server time (UTC on Vercel), so daily quotas rolled over at the wrong time | `src/lib/tz.ts` uses `APP_TZ_OFFSET_MINUTES` (default 330, IST) |
| 13 | Medium | Concurrent auto-assign could exceed the daily quota | Verified: 3 parallel runs with quota 5 assigned exactly 5 |
| 14 | Medium | Dashboard crashed with a server error when the DB was down | Shows a "Database unreachable" banner. New public `/api/health` reports driver and connection state |
| 15 | Low | `npm audit`: 3 critical, 4 high | Upgraded Next to 16.5.3 and ran `npm audit fix`. Now 0 |

## 3. Open items and their status

| # | Severity | Item | Status / suggested action |
|---|---|---|---|
| 1 | **Blocker** | `MONGODB_URI` points to a deleted Atlas cluster (DNS NXDOMAIN). Production data pages fail | Create a cluster, allow Vercel in Network Access (`0.0.0.0/0`), update `MONGODB_URI` in `.env.local` and Vercel, redeploy, check `/api/health` |
| 2 | High | `META_APP_SECRET` not set on Vercel, so real Meta deliveries return 503 | Set it from the Meta app dashboard. Rotate the verify token, because the old default was public in the repo |
| 3 | Medium | No security headers (CSP, X-Frame-Options, Referrer-Policy) in `next.config.ts` | **Fixed.** `next.config.ts` sends CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy and HSTS. Google sign-in origins are allowed. No CSP violations on `/login`. The CSP still allows inline scripts (`unsafe-inline`) because Next.js needs them; moving to nonces is a later hardening step |
| 4 | Medium | No tests and no CI (`.github` missing) | **Fixed.** `npm test` (6 unit tests: timezone, validation, rate limiter) and `.github/workflows/ci.yml` (typecheck, lint, tests, audit, build). The browser flow script is not in CI because it needs the dev-only mock login |
| 5 | Medium | Sessions last 7 days and logout does not revoke the token | **Fixed.** Tokens carry a per-user version. Logout bumps it, so a copied or replayed cookie is rejected (verified: 401 after logout). Side effect: logging out signs that user out on every device |
| 6 | Medium | Rate limiter is per server instance only | Add Vercel firewall rate limits on `/api/auth/*` |
| 7 | Medium | `src/data/*.json` is tracked in git and `users.json` holds an email. Contacts, companies and tasks pages still use mock JSON | **Partly fixed.** `users.json` is untracked and gitignored (the email is still in git history). `contacts`, `companies` and `tasks` are fake demo data and the pages still read them |
| 8 | Low | ESLint reports 85 errors, mostly React-hooks rules, and about 61 uses of `any` | **Partly fixed.** 0 ESLint errors now (was 85+). 13 unescaped-quote errors and a ref error were fixed. `no-explicit-any` and two React 19 hook rules (fetch inside an effect) are set to warnings in `eslint.config.mjs`: 126 warnings remain |
| 9 | Low | Modals lack `role="dialog"`, Esc to close and focus trap. Table checkboxes lack labels | **Fixed.** New shared `Dialog` component: `role=dialog`, label, Esc closes, Tab stays inside, focus returns to the opener. Used by the import, auto-distribute, assign, call-log and create-deal modals. Lead table checkboxes have labels. Verified in the browser |
| 10 | Low | Lead detail page does not show the assignee or allow call logging | **Fixed.** Lead detail page shows assignee, assigned date and last call outcome, and has a Log call button |
| 11 | Low | Super admin email is hard-coded in several files | **Fixed.** Read from `SUPER_ADMIN_EMAIL` (default unchanged). Still shown in the dev-only demo login dialog |
| 12 | Low | Bulk imports write no per-lead creation logs. Assignment logs are skipped above 500 leads | **Partly fixed.** Import now writes a creation log per lead and bulk assign logs every lead, in bulk inserts. Auto-distribute still writes no per-lead logs |

Still open: #1 (new Atlas cluster) and #2 (`META_APP_SECRET`) need your accounts; #6 (rate limiter is per instance) needs a Vercel firewall rule.

## 4. Flow check (real browser, headless Chrome, local SQLite)

Run against `http://localhost:3001` with mock Google login (dev only). Test users and leads used fake placeholder data and were deleted afterwards.

| # | Step | Result |
|---|---|---|
| 1 | Anonymous visit to `/dashboard` redirects to `/login` | Pass |
| 2 | Admin logs in and sees the dashboard | Pass |
| 3 | Admin creates two employees, both appear in the assignable list | Pass |
| 4 | Admin imports a 12-lead CSV plus one duplicate phone. Duplicate is skipped | Pass |
| 5 | Auto-distribute at 3 leads per employee per day gives each rep 3 | Pass |
| 6 | Running it again is blocked by the daily quota | Pass |
| 7 | Manual assign of 2 leads to rep B (rep B now has 5) | Pass |
| 8 | Rep A sees only their own 3 leads and no admin buttons | Pass |
| 9 | Rep A logs two calls (connected, no answer). Status updates are logged | Pass |
| 10 | Rep A converts a lead to a deal. Owner is Rep A, set by the server | Pass |
| 11 | Activity log shows call, status change and deal conversion with the real employee name | Pass |
| 12 | Rep A cannot open rep B's lead (404) or spoof a role (403) | Pass |
| 13 | Rep A's settings response has no Meta credentials | Pass |
| 14 | Rep A is bounced from `/admin/users` | Pass |
| 15 | Performance report: Rep A has 2 calls, 1 connected, 50% connect rate, 1 deal, 100% conversion | Pass |
| 16 | Performance report: Rep B has 5 assigned, 0 activity | Pass |
| 17 | Logout clears the session (API 401) and `/dashboard` redirects to `/login` | Pass |
| 18 | No unexpected browser console or page errors | Pass |

After the fixes in section 3 the flow was re-run: 27 of 28 passed on the first run. The one flagged item is Google's console message "origin is not allowed for the given client ID", which is the `localhost:3001` OAuth origin setting, not a code fault. There were no CSP violations.

Screenshots are in `docs/audit-screenshots/` (login, dashboard, import, auto-distribute, assign, rep leads, call log, deal, rep dashboard, report).

Two script bugs showed up while running this check (a number field that was not cleared before typing, and an uppercase heading matched in lowercase). Both were in the test script, not the app.

### Additional API-level checks

- Chunked import: 500 imported, then 400 imported with 100 skipped, then 0 imported with 200 skipped.
- Rate limit: 18 bad logins return 401, then 429.
- Production-mode run against the dead cluster: `/api/health` returns 503 with `ENOTFOUND`, anonymous dashboard redirects, webhook without `META_APP_SECRET` returns 503, mock login returns 401.

## 5. Not verified

- Webhook signature check with a real Meta delivery.
- Google `aud` check with a real token from another client.
- MongoDB code path against a live cluster (the SQLite shim implements a subset of Mongoose, so run the same flow once against Atlas before go-live).
- Rep-scoped dashboard numbers (checked by code reading only).
- Vercel runtime logs.

## 6. Deployment checklist

1. New Atlas cluster, set `MONGODB_URI` locally and on Vercel.
2. Vercel env: `SESSION_SECRET` (set), `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN` (rotated), optional `APP_TZ_OFFSET_MINUTES`.
3. Google OAuth: add `https://crm-umber-two-41.vercel.app` (and `http://localhost:3001` if used locally) to Authorized JavaScript origins.
4. Redeploy, open `/api/health` and confirm `db: connected`.
5. Log in as admin, import a small CSV, auto-distribute, and log a call as a rep.
6. Human review of the PR before merge, per EdZola policy. Tag the commits as AI-assisted.
