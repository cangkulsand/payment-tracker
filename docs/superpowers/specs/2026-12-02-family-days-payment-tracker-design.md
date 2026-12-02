# Family Days Payment Tracker — Design

Date: 2026-12-02
Status: draft, awaiting approval

## 1. Intent

The family runs a shared "Family Day" fund. Each participant pays a monthly contribution over a fixed period. The past round (Jul 2023 – Jan 2026) was tracked in a Google Form + spreadsheet (`family-days/Bayaran Duit Hari Keluarga.xlsx`). That spreadsheet stays the record for the past round; **this app is for the next Family Day round onward.**

What the spreadsheet showed (and what the app must do better):
- One person entered every payment through a Google Form, one row per person per month, with "Paid"/"Unpaid" rows typed in by hand (355 rows, 111 of them "Unpaid" placeholders).
- People pay in lump sums (RM270, RM160, RM110…), which were logged against a single month. → The app tracks **amounts paid**, not month checkboxes, and fills months in order from the amount.
- The summary text went stale: the dashboard sheet still says RM210, "Julai 2023 – Mac 2026" and "Rabiatul 3 bulan", while the newer pivot sheet says RM310, Jul 2023 – Jan 2026, Rabiatul 13 months (Jan 2025 – Jan 2026). → The app computes every summary line from the admin's rules, never from typed text.
- The rules the past round used, which the app must be able to express: 18 participants × 31 months × RM10 = RM310 each; one late joiner (13 months, RM130); opening balance RM300. Expected final total RM6,010; collected RM3,880 (RM3,580 paid + RM300 opening).

The app replaces this with a web app where:
- each family member logs in, uploads a receipt when they pay, and sees their own history and how much they still owe;
- an admin approves receipts and configures the rules (period, rate, who participates, per-person exceptions);
- everyone stops relying on one person's spreadsheet to know where the fund stands.

## 2. Goals

- Member login with their own account; admin account(s) with elevated rights.
- Member: upload a payment receipt (image or PDF) with amount and date; see payment history with status; see **total owed, paid, remaining**, and **owed up to this month**.
- Admin: approve/reject receipts; record payments without a receipt (cash); create and edit collections; add participants with per-person overrides; see fund summary matching the format above; manage user accounts.
- Modern **glassmorphism** look (frosted translucent cards, soft gradient background, light + dark).
- Works well on phones (most members will upload from a phone).

## 3. Non-goals (v1)

- Online payment processing (FPX, card). Members pay by bank transfer/cash outside the app and upload proof.
- Email/WhatsApp notifications and reminders.
- Paying through the app (FPX via ToyyibPay/Billplz). Interesting for later; not now.
- Matching receipts against bank statements.
- Public self-sign-up.
- Languages other than English.

## 3a. Past round import (in scope)

14 of 19 members have not finished paying the Jul 2023 – Jan 2026 round (RM2,130 outstanding). The app starts with that round loaded so they can finish paying in the app:
- Collection: Jul 2023 – Jan 2026, RM10/month, opening balance RM300, status active.
- 19 participants from sheet "Jumlah Perlu Bayar"; Rabiatul start 2025-01 (13 months, RM130).
- Each "Paid" row in "Form Responses 1" (244 rows, sum RM3,580) becomes an approved, admin-recorded payment dated by its timestamp. "Unpaid" rows are skipped. Zero-amount rows are skipped.
- One-off import script, run once; logins are linked to participants afterwards.
- After import the summary must show: Expected RM6,010, Collected RM3,880, Remaining RM2,130.

## 3b. Automatic receipt check (option A, in scope)

When a member uploads a receipt, an AI vision model reads it and the app checks it. The admin still approves.
- Reads: amount, date/time, reference number, recipient name and account number, bank.
- Pre-fills the upload form; member can correct.
- Flags shown to admin:
  - recipient account ≠ the fund account set by admin (today: the admin's personal account)
  - amount read ≠ amount entered
  - reference number already used on another payment (duplicate)
  - receipt date before the collection start or in the future
  - could not read the receipt
- No flags → shown as "Looks good" in the admin queue for one-tap approve. Never auto-approved.
- The check cannot detect a forged receipt; the admin approval stays.
- Model: Cloudflare Workers AI vision model (same platform, free tier). If it reads Malaysian bank receipts poorly, switch to the Claude API. Builder tests with real receipts first.

## 4. Anti-goals

- A member can see another member's receipts or balance (only the fund-level summary may be shared — see §8 calls).
- A pending or rejected receipt counts toward the "collected" total.
- Totals in the app disagree with the admin's rules (the hand-calculated RM6,010 must be reproducible from configuration).
- Receipt files reachable by a guessable public URL.

## 5. Constraints and chosen stack

| Concern | Choice |
|---|---|
| UI base | TailAdmin React (MIT) — `D:\sharhan\development\free-react-tailwind-admin-dashboard-main`: Vite, React 19, Tailwind, ApexCharts, react-router, i18next |
| Styling | Tailwind CSS, glass theme layered on TailAdmin components |
| Hosting (frontend) | Cloudflare Pages |
| API | Cloudflare Worker with Hono |
| Database | Neon Postgres, accessed via Drizzle ORM (Neon serverless driver) |
| Auth | Better Auth (email + password, `admin` plugin for roles/user management), tables in Neon |
| Receipt storage | Cloudflare R2, private bucket, served only through the Worker after an auth check |
| Code | GitHub repo; Cloudflare Pages/Workers deploy from it |

Money stored as integer **sen** (RM10.00 = 1000) to avoid floating-point errors. Months stored as `YYYY-MM`.

## 6. Approaches considered

**Auth**
- **Better Auth (picked by user).** Open source, no per-user cost, accounts live in Neon next to payment data, runs on Workers, admin plugin gives roles + ban/create/reset.
- Clerk. Hosted UI, quickest setup, but user data lives outside Neon and free-tier limits apply. Not needed for ~20 users.

**Stack**
- **Vite SPA + Worker API + Neon + R2 (picked).** Reuses TailAdmin directly; all on Cloudflare free tiers.
- Next.js on Vercel. Would mean porting TailAdmin and leaving Cloudflare; no benefit at this size.
- Local-only template (e.g. tailexpense / IndexedDB). Rejected: members can't share data.

## 7. Domain model and payment logic

### Entities

- **user** (Better Auth): name, email, password hash, `role` = `member` | `admin`, banned flag. Admin creates accounts.
- **collection**: a fund round, e.g. the next Family Day. `name`, `start_month`, `end_month`, `monthly_amount` (e.g. 1000 sen), `opening_balance` (carried over from the previous round, e.g. 30000 sen), `status` (active/closed). Admin can **copy the participant list from a previous collection** when starting a new round.
- **participant**: links a user to a collection, with optional overrides:
  - `start_month` / `end_month` (default: collection's)
  - `monthly_amount` (default: collection's)
  - `excused_months` (list of `YYYY-MM` the person does not owe)
  - `adjustment` (± sen, with a note, for one-off corrections)
  - `display_name` (so a participant can exist before they have a login, e.g. a child; user link optional)
- **settings**: fund account number and account name (used by the receipt check).
- **payment**: `participant_id`, `amount`, `paid_on` date, `receipt_key` (R2, optional when admin-recorded), `note`, `reference_no`, `ai_reading` (JSON of what the AI read), `flags` (list), `status` = pending | approved | rejected, `reject_reason`, `submitted_by`, `reviewed_by`, `reviewed_at`.
- **audit_log**: who changed what (payment review, rule edits) and when.

### Calculation (per participant)

```
months_owed     = months in [start_month, end_month] minus excused_months
total_owed      = months_owed × monthly_amount + adjustment
owed_to_date    = (months_owed that are ≤ current month) × monthly_amount + adjustment
paid            = sum(approved payments)
remaining       = total_owed − paid           (negative = overpaid/credit)
arrears         = max(0, owed_to_date − paid)
```

Month grid: approved payments are applied to the person's owed months oldest-first (so a RM40 payment marks four RM10 months paid). The grid is display only; balances come from the formulas above.

### Calculation (collection summary)

```
Total Collected        = opening_balance + sum(approved payments, all participants)
Expected Final Total   = opening_balance + sum(total_owed, all participants)
Remaining to Collect   = Expected Final Total − Total Collected
```

Acceptance check, using the past round's rules as a test fixture: collection Jul 2023 – Jan 2026 at RM10, opening RM300, 18 participants at full period + 1 participant with start 2025-01 → Expected Final Total **RM6,010**; with the spreadsheet's per-person paid totals (sum RM3,580) as approved payments → Total Collected **RM3,880**, Remaining **RM2,130**.

## 8. Screens

Member:
- **Login** (glass card on gradient).
- **My dashboard**: four stat cards — Total owed, Paid, Remaining, Arrears; progress bar; month grid (paid / due / excused / upcoming); collection summary card.
- **Upload payment**: amount, date paid, receipt (camera or file, image/PDF ≤ 5 MB), note. Shows as *pending* until approved.
- **History**: list of own payments with status, receipt preview, reject reason.

Admin:
- **Dashboard**: collection summary (Total Collected / Expected Final Total / Remaining to Collect), chart of collected per month, count of pending receipts.
- **Pending receipts queue**: view receipt, approve, reject with reason, edit amount before approving.
- **Participants table**: per person total owed / paid / remaining / arrears, sortable; drill into one person; edit overrides.
- **Record payment**: for cash or for importing past payments, no receipt required.
- **Collections**: create/edit/close a round (period, rate, opening balance).
- **Users**: create account, reset password, disable, set role.
- **Export**: CSV of participants and payments.

## 9. Security

- No public sign-up; admin creates accounts and sets an initial password; member changes it after first login.
- Every API route checks session; member routes are scoped to the caller's own participant rows; admin routes require `role = admin`.
- R2 bucket private; receipts streamed through `GET /api/receipts/:id` after ownership/admin check. Upload validates type (jpeg/png/webp/heic/pdf) and size.
- Secrets (Neon URL, Better Auth secret) in Cloudflare secrets, never in the repo.

## 10. Calls made by Claude (please check)

- Accounts created by admin only; email + password login (Google sign-in can be added later).
- No password-reset email in v1; admin resets passwords. (Avoids setting up an email service.)
- Members see the **fund-level summary** (Total Collected / Expected Final Total) but not other members' balances.
- Admin can edit a receipt's amount when approving (members sometimes type the wrong amount).
- Multiple collections supported so the next round reuses the app.
- Participant can exist without a login (admin records on their behalf).
- English only (user decision); TailAdmin's i18n setup is removed.
- UI text is short and simple (user decision): plain labels, one-line messages, no long help text.
- One admin (the user) to start; more admins can be added later.
- Light and dark glass themes.
- New round can copy participants from the previous round.
- Payments fill months oldest-first in the month grid.

## 11. Left to the builder

- Exact Drizzle schema, migrations, and Better Auth table setup.
- Component breakdown and which TailAdmin pages are kept/removed.
- Glass styling tokens (blur, opacity, gradient palette) within "modern glass".
- Image compression on upload, pagination, test strategy.

## 12. Decisions from the user

- RM310 per person was the past round's rule (RM210 is outdated).
- Auth: Better Auth.
- The spreadsheet covers the past round; the app is for the next Family Day onward.
- English only. Simple, short UI text.
- Import the past round so members can finish paying it.
- Receipt check: option A (AI reads + flags, admin approves). Option C (pay in app) later.
- Payments currently go to the user's own bank account.
- Glass, modern look; members upload receipts; each member has their own login; admin account; rules customizable by admin.
