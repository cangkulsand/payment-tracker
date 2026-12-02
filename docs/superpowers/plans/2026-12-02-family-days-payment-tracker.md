# Family Day Payment Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Project rule (AGENTS.md):** the coordinating agent does the work itself — execute with superpowers:executing-plans, no hand-off to other models.

**Goal:** A web app where family members log in, upload bank receipts (read and checked by AI), and see what they paid and still owe; an admin approves payments and sets the rules per Family Day round.

**Architecture:** One Cloudflare Worker serves the Vite/React SPA (static assets) and a Hono API under `/api`. Data in Neon Postgres via Drizzle; auth by Better Auth (tables in Neon); receipt files in a private R2 bucket; receipt reading by Workers AI. All money/month logic lives in pure functions in `worker/lib/`, tested first. The Hono app is built by `createApp(deps)` so tests inject an in-memory Postgres (PGlite), a fake session, fake storage and fake AI.

**Tech Stack:** Vite 8, React 19, react-router 8, Tailwind 4 (from TailAdmin), Hono, Drizzle ORM + `@neondatabase/serverless`, Better Auth (+ admin plugin), Cloudflare Workers + `@cloudflare/vite-plugin`, R2, Workers AI, Vitest, PGlite, exceljs.

**Spec:** `docs/superpowers/specs/2026-12-02-family-days-payment-tracker-design.md`

## Global Constraints

- Project root: `D:\sharhan\development\family-days\`. UI base copied from `D:\sharhan\development\free-react-tailwind-admin-dashboard-main` (MIT; keep its `LICENSE.md`).
- English only. Remove TailAdmin's i18n (`i18next`, `react-i18next`, `src/i18n`, `src/locales`, `LanguageContext`).
- UI text short and simple: plain labels, one-line messages, no help paragraphs.
- Money is integer **sen** everywhere (RM10.00 = `1000`). Format only in the UI: `RM 1,234.00`.
- Months are strings `YYYY-MM`.
- No public sign-up. Admin creates accounts.
- Only `approved` payments count toward paid/collected.
- Receipts never public: served only by `GET /api/receipts/:paymentId` after an owner/admin check.
- Receipt types: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; max 5 MB. (HEIC dropped: browsers can't show it; phone cameras via `<input capture>` give JPEG.)
- AI never approves. It only pre-fills and flags.
- `Bayaran Duit Hari Keluarga.xlsx` contains family names and an email: it is in `.gitignore` and never committed or uploaded anywhere except the user's own Neon DB via the import script.
- Secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`) only in `.dev.vars` (gitignored) and `wrangler secret`.
- Glass look: translucent cards (`bg-white/10`–`/60`, `backdrop-blur-xl`, `border-white/20`, soft shadow) over a gradient background; light and dark.

## Review Focus

1. **Password hashing CPU on Workers** — Better Auth's default scrypt can exceed the Workers CPU limit, so login fails in production only. Expect login to work on deploy → Task 4 uses Web Crypto PBKDF2 and tests hash/verify.
2. **Masked account numbers on receipts** (e.g. `****5678`, `1234-XXXX-5678`) — a real payment to the fund account must not be flagged "wrong account". → Task 6 test `masked account matches last 4 digits`.
3. **Overpayment / payment larger than the whole round** — RM400 on a RM310 round shows Remaining `-RM90` as credit, grid all paid, no crash. → Task 2 test.
4. **A member reading another member's data or receipt by changing an id** — expect 403. → Task 5 and Task 6 tests.
5. **AI returns junk or non-JSON, or a PDF is uploaded** — upload still works; reading is empty and the payment is flagged `unreadable`. → Task 6 tests.

---

## File Structure

```
family-days/
  package.json, vite.config.ts, wrangler.jsonc, tsconfig*.json, vitest.config.ts, drizzle.config.ts
  .gitignore, .dev.vars.example, README.md, LICENSE.md (TailAdmin)
  shared/types.ts            API response types used by worker and src
  worker/
    index.ts                 Worker entry: builds deps from env, mounts createApp
    app.ts                   createApp(deps): Hono app, all routes mounted
    deps.ts                  AppDeps type
    auth.ts                  createAuth(db, env): Better Auth instance
    password.ts              PBKDF2 hash/verify
    middleware.ts            requireUser, requireAdmin
    db/schema.ts             app tables
    db/auth-schema.ts        Better Auth tables (generated)
    db/client.ts             Neon Drizzle client
    lib/months.ts            month helpers
    lib/balance.ts           resolveRule, computeBalance, monthGrid, summarizeCollection
    lib/receiptCheck.ts      checkReceipt (flags)
    lib/receiptRead.ts       readReceipt (Workers AI), parseReading
    lib/csv.ts               toCsv
    routes/me.ts             member routes
    routes/payments.ts       upload/read/submit/receipt file
    routes/admin.ts          admin routes
  scripts/
    create-admin.ts          first admin account
    import-excel.ts          CLI: load past round into Neon
    excel.ts                 parseFamilyDayWorkbook (pure-ish, tested)
  tests/
    helpers/testDb.ts        PGlite + migrations + fixtures
    helpers/fakes.ts         fake session, storage, AI
    *.test.ts
  drizzle/                   generated migrations
  src/                       React app (from TailAdmin, trimmed)
    lib/api.ts, lib/auth-client.ts, lib/format.ts
    components/glass/*       GlassCard, StatCard, MonthGrid, StatusBadge, FlagList
    pages/Login.tsx
    pages/member/Dashboard.tsx, Pay.tsx, History.tsx
    pages/admin/AdminHome.tsx, Queue.tsx, Participants.tsx, ParticipantDetail.tsx,
                RecordPayment.tsx, Collections.tsx, Users.tsx, Settings.tsx
    routes/RequireAuth.tsx
```

## Shared types (`shared/types.ts`) — used by Tasks 5–11

```ts
export type Month = string;                       // 'YYYY-MM'
export type PaymentStatus = 'pending' | 'approved' | 'rejected';
export type Flag = 'unreadable' | 'wrong_account' | 'amount_mismatch' | 'duplicate_reference' | 'date_out_of_range';
export interface Balance { monthsOwed: number; totalOwedSen: number; owedToDateSen: number; paidSen: number; remainingSen: number; arrearsSen: number }
export type GridState = 'paid' | 'partial' | 'due' | 'upcoming' | 'excused';
export interface GridCell { month: Month; state: GridState }
export interface Summary { collectedSen: number; expectedSen: number; remainingSen: number }
export interface ReceiptReading { amountSen: number | null; paidAt: string | null; referenceNo: string | null; recipientName: string | null; recipientAccount: string | null; bank: string | null }
export interface CollectionDto { id: string; name: string; startMonth: Month; endMonth: Month; monthlyAmountSen: number; openingBalanceSen: number; status: 'active' | 'closed' }
export interface PaymentDto { id: string; participantId: string; participantName: string; amountSen: number; paidOn: string; referenceNo: string | null; note: string | null; status: PaymentStatus; flags: Flag[]; rejectReason: string | null; hasReceipt: boolean; createdAt: string }
export interface MyCollectionDto { collection: CollectionDto; participantId: string; balance: Balance; grid: GridCell[]; summary: Summary }
export interface ParticipantRowDto { id: string; displayName: string; userId: string | null; startMonth: Month | null; endMonth: Month | null; monthlyAmountSen: number | null; excusedMonths: Month[]; adjustmentSen: number; adjustmentNote: string | null; balance: Balance }
```

---

### Task 1: Project scaffold

**Files:**
- Create: `family-days/` from a copy of TailAdmin (exclude `node_modules`, `.git`, `banner.png`)
- Create: `wrangler.jsonc`, `worker/index.ts`, `worker/app.ts`, `worker/deps.ts`, `vitest.config.ts`, `.gitignore`, `.dev.vars.example`
- Modify: `package.json`, `vite.config.ts`, `src/App.tsx`, `src/main.tsx`
- Delete: TailAdmin demo pages (`pages/Calendar`, `Charts`, `Forms`, `Tables`, `UiElements`, `UserProfiles`, `Dashboard/Ecommerce`, `AuthPages/SignUp`), `components/ecommerce`, `components/calendar`, `components/UserProfile`, i18n files, and now-unused deps (`@fullcalendar/*`, `jsvectormap`, `leaflet`, `maplibre-gl`, `react-map-gl`, `swiper`, `prismjs`, `react-dnd*`, `i18next`, `react-i18next`, `temporal-polyfill`)
- Test: `tests/health.test.ts`

**Interfaces:**
- Produces: `createApp(deps: AppDeps): Hono`; `AppDeps` (filled in by later tasks; start with `{}`); route `GET /api/health → {ok: true}`.
- `wrangler.jsonc`: `main: "worker/index.ts"`, `assets: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] }`, `compatibility_flags: ["nodejs_compat"]`, R2 binding `RECEIPTS` (bucket `family-days-receipts`), AI binding `AI`, vars `BETTER_AUTH_URL`, `AI_MODEL`.

- [ ] **Step 1:** Copy TailAdmin into `family-days/` (keep `docs/` and the xlsx already there). `git init`. `.gitignore` adds `node_modules`, `dist`, `.dev.vars`, `.wrangler`, `*.xlsx`.
- [ ] **Step 2:** Trim demo pages, components, i18n and unused deps listed above. `App.tsx` keeps one placeholder route `/` and `NotFound`.
- [ ] **Step 3:** Add deps: `hono`, `@cloudflare/vite-plugin`, `wrangler`, `vitest`. Add `cloudflare()` to `vite.config.ts` plugins. Scripts: `dev: vite`, `build: tsc -b && vite build`, `test: vitest run`, `deploy: npm run build && wrangler deploy`, `cf-typegen: wrangler types`.
- [ ] **Step 4: Write failing test** `tests/health.test.ts`:
```ts
const res = await createApp({} as AppDeps).request('/api/health');
expect(res.status).toBe(200);
expect(await res.json()).toEqual({ ok: true });
```
- [ ] **Step 5:** Run `npm test` → FAIL (no app). Implement `createApp` with the health route; `worker/index.ts` exports `{ fetch: (req, env, ctx) => createApp(buildDeps(env)).fetch(req, env, ctx) }`.
- [ ] **Step 6:** `npm test` → PASS. `npm run dev` → page loads at the dev URL; `/api/health` returns `{"ok":true}`. `npm run build` succeeds.
- [ ] **Step 7: Commit** `chore: scaffold family-days from TailAdmin with Worker + Hono`

---

### Task 2: Month and balance logic

**Files:**
- Create: `worker/lib/months.ts`, `worker/lib/balance.ts`, `shared/types.ts`
- Test: `tests/months.test.ts`, `tests/balance.test.ts`

**Interfaces:**
- Produces:
  - `monthsBetween(start: Month, end: Month): Month[]` (inclusive; `[]` if start > end)
  - `currentMonth(now: Date): Month` (Asia/Kuala_Lumpur time zone)
  - `interface Rule { startMonth: Month; endMonth: Month; monthlyAmountSen: number; excusedMonths: Month[]; adjustmentSen: number }`
  - `resolveRule(c: {startMonth, endMonth, monthlyAmountSen}, p: {startMonth: Month|null, endMonth: Month|null, monthlyAmountSen: number|null, excusedMonths: Month[], adjustmentSen: number}): Rule`
  - `computeBalance(rule: Rule, paidSen: number, now: Month): Balance`
  - `monthGrid(rule: Rule, paidSen: number, now: Month): GridCell[]`
  - `summarizeCollection(openingBalanceSen: number, balances: Balance[]): Summary`

Formulas (spec §7): `owedMonths = monthsBetween(start,end) − excused`; `totalOwed = owedMonths.length × rate + adjustment`; `owedToDate` counts owed months `≤ now`, plus adjustment; `remaining = totalOwed − paid`; `arrears = max(0, owedToDate − paid)`. Summary: `collected = opening + Σpaid`; `expected = opening + ΣtotalOwed`; `remaining = expected − collected`.
Grid: walk owed months oldest-first spending `paidSen` (≥ rate → `paid`, 0 < left < rate → `partial`); unpaid months are `due` if `≤ now` else `upcoming`; excused months appear in order as `excused`.

- [ ] **Step 1: Write failing tests** (spec values):
```ts
expect(monthsBetween('2023-07','2026-01')).toHaveLength(31);
expect(monthsBetween('2025-01','2026-01')).toHaveLength(13);
expect(currentMonth(new Date('2026-11-30T17:00:00Z'))).toBe('2026-12'); // KL is UTC+8

const full = { startMonth:'2023-07', endMonth:'2026-01', monthlyAmountSen:1000, excusedMonths:[], adjustmentSen:0 };
expect(computeBalance(full, 12000, '2026-12')).toEqual({ monthsOwed:31, totalOwedSen:31000, owedToDateSen:31000, paidSen:12000, remainingSen:19000, arrearsSen:19000 });
// mid-round: owed to date only counts months so far
expect(computeBalance(full, 0, '2023-09').owedToDateSen).toBe(3000);
// excused months
expect(computeBalance({ ...full, excusedMonths:['2024-01','2024-02'] }, 0, '2026-12').totalOwedSen).toBe(29000);
// overpay (Review Focus 3)
const over = computeBalance(full, 40000, '2026-12');
expect(over.remainingSen).toBe(-9000); expect(over.arrearsSen).toBe(0);
expect(monthGrid(full, 40000, '2026-12').every(c => c.state === 'paid')).toBe(true);
// lump sum fills oldest first
const g = monthGrid(full, 4500, '2026-12');
expect(g.slice(0,5).map(c=>c.state)).toEqual(['paid','paid','paid','paid','partial']);
expect(g[5].state).toBe('due');
// resolveRule: participant override wins, null falls back
expect(resolveRule(coll, { startMonth:'2025-01', endMonth:null, monthlyAmountSen:null, excusedMonths:[], adjustmentSen:0 }).startMonth).toBe('2025-01');
// past round acceptance (spec §7): 18 × RM310 + Rabiatul RM130 + opening RM300
const paid = { Sharhan:310, Rabiatul:100, Ila:310, Nabilah:230, Abah:310, Mama:310, Aiman:310, Syafiqah:120, Along:120, 'Abang long':120, Amir:190, Nabihah:120, Syazwan:120, 'Mamu Am':90, Ikram:170, 'Khala Lina':170, 'Khalu Sham':170, Faiz:170, Muiz:140 };
// build balances: Rabiatul startMonth '2025-01', others full; paid × 100 sen
expect(summarizeCollection(30000, balances)).toEqual({ collectedSen:388000, expectedSen:601000, remainingSen:213000 });
```
- [ ] **Step 2:** `npx vitest run tests/months.test.ts tests/balance.test.ts` → FAIL.
- [ ] **Step 3:** Implement the functions above.
- [ ] **Step 4:** Run again → PASS.
- [ ] **Step 5: Commit** `feat: month and balance calculations`

---

### Task 3: Database schema and test database

**Files:**
- Create: `worker/db/schema.ts`, `worker/db/client.ts`, `drizzle.config.ts`, `tests/helpers/testDb.ts`
- Generate: `worker/db/auth-schema.ts` (Task 4 regenerates if needed), `drizzle/*.sql`
- Test: `tests/db.test.ts`

**Interfaces:**
- Produces Drizzle tables (ids `text` UUIDs via `crypto.randomUUID()`, timestamps `timestamptz default now()`):
  - `collection`: `id, name, startMonth, endMonth, monthlyAmountSen int, openingBalanceSen int default 0, status text default 'active', createdAt`
  - `participant`: `id, collectionId → collection, userId → user.id null, displayName, startMonth null, endMonth null, monthlyAmountSen int null, excusedMonths text[] default '{}', adjustmentSen int default 0, adjustmentNote null`; unique `(collectionId, userId)` where userId not null
  - `receiptUpload`: `id, userId, r2Key, mime, reading jsonb null, createdAt`
  - `payment`: `id, participantId → participant, amountSen int, paidOn date, receiptKey null, referenceNo null, note null, aiReading jsonb null, flags text[] default '{}', status text default 'pending', rejectReason null, submittedBy, reviewedBy null, reviewedAt null, createdAt`; index on `referenceNo`
  - `setting`: `key text pk, value text` (keys: `fund_account_no`, `fund_account_name`)
  - `auditLog`: `id, actorId, action, entity, entityId, detail jsonb, createdAt`
- `type DB = PgDatabase<…>` exported from `worker/db/client.ts`; `createDb(databaseUrl: string): DB` (neon-http driver).
- `createTestDb(): Promise<DB>` — PGlite + `migrate()` from `drizzle/`; `seedPastRound(db)` fixture: past-round collection + 19 participants (Rabiatul start `2025-01`) + one approved payment per person with the paid totals from Task 2.

- [ ] **Step 1:** Install `drizzle-orm`, `@neondatabase/serverless`, `drizzle-kit`, `@electric-sql/pglite`, `better-auth`. Generate Better Auth tables with `npx @better-auth/cli generate --output worker/db/auth-schema.ts` against a minimal `worker/auth.ts` stub using the admin plugin (Task 4 fills it in).
- [ ] **Step 2: Write failing test** `tests/db.test.ts`: after `seedPastRound`, `select count(*) from participant` = 19; sum of approved payment amounts = `358000`.
- [ ] **Step 3:** Run → FAIL. Write `schema.ts`, `drizzle-kit generate`, `testDb.ts`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: database schema and PGlite test helper`

---

### Task 4: Authentication

**Files:**
- Create: `worker/auth.ts`, `worker/password.ts`, `worker/middleware.ts`, `scripts/create-admin.ts`, `tests/helpers/fakes.ts`
- Modify: `worker/app.ts`, `worker/deps.ts`, `worker/index.ts`
- Test: `tests/password.test.ts`, `tests/middleware.test.ts`

**Interfaces:**
- `hashPassword(pw: string): Promise<string>` / `verifyPassword({hash, password}): Promise<boolean>` — PBKDF2-SHA256 via `crypto.subtle`, 100,000 iterations, 16-byte salt, stored as `pbkdf2$<iter>$<saltB64>$<hashB64>` (Review Focus 1).
- `createAuth(db: DB, env: {BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string})` → `betterAuth({ database: drizzleAdapter(db, {provider:'pg', schema}), emailAndPassword: { enabled: true, disableSignUp: true, password: { hash: hashPassword, verify: verifyPassword } }, plugins: [admin()] })`.
- `AppDeps` gains `db: DB`, `getSession(req: Request): Promise<{ user: { id: string; name: string; role: 'admin' | 'user' } } | null>`, `authHandler(req: Request): Promise<Response>`.
- Middleware: `requireUser` sets `c.var.user` or returns 401 `{error:'Please log in'}`; `requireAdmin` returns 403 `{error:'Admins only'}` when `role !== 'admin'`.
- Routes: `app.on(['GET','POST'], '/api/auth/*', c => deps.authHandler(c.req.raw))`.
- `fakeSession(user | null)` in `tests/helpers/fakes.ts`.
- `scripts/create-admin.ts --email --name --password`: creates the user with role `admin` via `auth.api.createUser` (server-side). If that requires an admin session, create via `(await auth.$context).internalAdapter.createUser` + `linkAccount` with `providerId:'credential'` and `hashPassword`.

- [ ] **Step 1: Write failing tests:** `verifyPassword({hash: await hashPassword('abc12345'), password:'abc12345'})` is `true`, wrong password `false`, two hashes of the same password differ. Middleware: a test route behind `requireUser` → 401 with no session, 200 with session; behind `requireAdmin` → 403 for role `user`, 200 for `admin`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the above.
- [ ] **Step 4:** Run → PASS. With a Neon dev branch in `.dev.vars` (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=http://localhost:5173`): `npx drizzle-kit migrate`, run `create-admin`, then `curl -X POST /api/auth/sign-in/email` with those credentials → 200 with a session cookie; `/api/auth/sign-up/email` → refused.
- [ ] **Step 5: Commit** `feat: Better Auth with PBKDF2 and role middleware`

---

### Task 5: Member API

**Files:**
- Create: `worker/routes/me.ts`
- Modify: `worker/app.ts`
- Test: `tests/me.test.ts`

**Interfaces:**
- `GET /api/me` → `{ user: {id, name, role}, collections: MyCollectionDto[] }` — every participant row linked to the user (active collections first). `summary` uses all participants of that collection.
- `GET /api/me/payments?collectionId=` → `PaymentDto[]` of the caller's own participant, newest first.
- Uses `resolveRule`, `computeBalance`, `monthGrid`, `summarizeCollection` (Task 2) and `currentMonth(new Date())`.
- Helper `loadCollectionBalances(db, collectionId, now): Promise<{ participant, balance }[]>` in `worker/lib/balance.ts`, reused by Task 7.

- [ ] **Step 1: Write failing tests** (PGlite + `seedPastRound`, link Syafiqah and Sharhan to users):
  - Syafiqah `GET /api/me` → `balance.paidSen 12000`, `remainingSen 19000`; `summary` = `{collectedSen:388000, expectedSen:601000, remainingSen:213000}`.
  - Pending and rejected payments added for Syafiqah do not change `paidSen`.
  - Syafiqah `GET /api/me/payments?collectionId=` only returns her payments; never Sharhan's (Review Focus 4).
  - No session → 401.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: member balance and history API`

---

### Task 6: Receipt upload, AI reading and checks

**Files:**
- Create: `worker/lib/receiptCheck.ts`, `worker/lib/receiptRead.ts`, `worker/routes/payments.ts`
- Modify: `worker/app.ts`, `worker/deps.ts`, `tests/helpers/fakes.ts`
- Test: `tests/receiptCheck.test.ts`, `tests/receiptRead.test.ts`, `tests/payments.test.ts`

**Interfaces:**
- `AppDeps` gains `storage: { put(key: string, body: ArrayBuffer, mime: string): Promise<void>; get(key: string): Promise<{ body: ReadableStream; mime: string } | null> }` (R2 in prod, in-memory fake in tests) and `readReceipt(bytes: ArrayBuffer, mime: string): Promise<ReceiptReading | null>`.
- `parseReading(text: string): ReceiptReading | null` — pulls the first JSON object out of model text; amounts like `"RM 1,050.00"` → `105000`; returns `null` on junk.
- `makeReadReceipt(ai: Ai, model: string)` — PDFs return `null` without calling AI; images sent to the vision model with a prompt asking for JSON with keys `amount, date_time, reference_no, recipient_name, recipient_account, bank`; result through `parseReading`; any error → `null`.
- `checkReceipt(reading: ReceiptReading | null, ctx: { enteredAmountSen: number; fundAccountNo: string | null; collectionStart: Month; now: Date; referenceUsed: boolean }): Flag[]`:
  - `reading === null` → `['unreadable']` only
  - `wrong_account`: compare digits only; if the receipt number is masked (contains `*` or `X`), compare the last 4 visible digits; skip when `fundAccountNo` not set
  - `amount_mismatch`: `reading.amountSen` set and ≠ entered
  - `duplicate_reference`: `referenceUsed`
  - `date_out_of_range`: date before first day of `collectionStart` or after `now`
- Routes (all `requireUser`):
  - `POST /api/receipts/read` (multipart `file`) → validates type/size (400 `File must be an image or PDF under 5 MB`), stores at `receipts/<userId>/<uuid>`, inserts `receiptUpload` with reading → `{ uploadId, reading }`
  - `POST /api/payments` `{ participantId, amountSen, paidOn, referenceNo?, note?, uploadId }` → participant must belong to the caller (else 403); upload must be the caller's; `amountSen` integer 1..10,000,000; flags from `checkReceipt` (referenceUsed = another payment with same non-empty `referenceNo`, not rejected); creates `pending` payment → `PaymentDto`
  - `GET /api/receipts/:paymentId` → streams file if caller owns the payment's participant or is admin; else 403; no receipt → 404

- [ ] **Step 1: Write failing tests:**
  - `checkReceipt` cases: clean → `[]`; null → `['unreadable']`; fund `1234567890`, receipt `****7890` → no `wrong_account` (Review Focus 2); receipt `9999990000` → `wrong_account`; amount 1000 vs 2000 → `amount_mismatch`; `referenceUsed` → `duplicate_reference`; date `2023-06-15` with start `2023-07` → `date_out_of_range`; tomorrow → `date_out_of_range`.
  - `parseReading`: ``'Here:\n```json\n{"amount":"RM 1,050.00","reference_no":"ABC123"}\n```'`` → `amountSen 105000, referenceNo 'ABC123'`; `'sorry I cannot'` → `null` (Review Focus 5).
  - Routes with fakes: upload PDF → reading `null`, submit → flags `['unreadable']`, status `pending` (Review Focus 5); `.exe`/6 MB → 400; submit for someone else's `participantId` → 403; other member `GET /api/receipts/:id` → 403, owner 200, admin 200 (Review Focus 4); second payment with same reference → `duplicate_reference`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Manual AI check: `npm run dev`, upload 3 real receipts (e.g. Maybank, CIMB, DuitNow screenshot) through `/api/receipts/read`; confirm amount/reference/account read correctly. If 2+ are wrong, switch `AI_MODEL` to another vision model in the Workers AI catalog; if still poor, note it and tell the user (spec: Claude API fallback is a later decision).
- [ ] **Step 6: Commit** `feat: receipt upload with AI reading and checks`

---

### Task 7: Admin API

**Files:**
- Create: `worker/routes/admin.ts`, `worker/lib/csv.ts`
- Modify: `worker/app.ts`
- Test: `tests/admin.test.ts`, `tests/csv.test.ts`

**Interfaces** (all `requireAdmin`; every write adds an `auditLog` row):
- `GET /api/admin/collections` → `CollectionDto[]`; `POST` `{name, startMonth, endMonth, monthlyAmountSen, openingBalanceSen, copyFromId?}` → copies `displayName`, `userId` of every participant from `copyFromId` (no overrides copied); `PATCH /:id` (any field incl. `status`).
- `GET /api/admin/collections/:id/summary` → `{ summary: Summary; pendingCount: number; collectedByMonth: { month: Month; sen: number }[] }` (approved payments grouped by `paidOn` month).
- `GET /api/admin/collections/:id/participants` → `ParticipantRowDto[]` (uses `loadCollectionBalances`); `POST` `{displayName, userId?, startMonth?, endMonth?, monthlyAmountSen?, excusedMonths?, adjustmentSen?, adjustmentNote?}`; `PATCH /api/admin/participants/:id` same fields; `DELETE` only if it has no payments (else 409 `Has payments`).
- `GET /api/admin/payments?status=&collectionId=&participantId=` → `PaymentDto[]`.
- `POST /api/admin/payments/:id/approve` `{ amountSen? }` → status `approved`, optional amount fix, `reviewedBy/At`; only from `pending` (else 409).
- `POST /api/admin/payments/:id/reject` `{ reason }` (required, 1–200 chars) → `rejected`.
- `POST /api/admin/payments` `{ participantId, amountSen, paidOn, note? }` → `approved`, no receipt, `flags: []`.
- `GET/PUT /api/admin/settings` `{ fundAccountNo, fundAccountName }`.
- `PATCH /api/admin/participants/:id/link` `{ userId | null }` → links a login to a participant.
- `GET /api/admin/collections/:id/export/participants.csv` (Name, Total owed, Paid, Remaining, Arrears — RM values) and `.../payments.csv` (Date, Name, Amount, Status, Reference, Note).
- `toCsv(rows: (string|number)[][]): string` — quotes fields containing `,`, `"` or newline; doubles `"`.
- User accounts (create, reset password, set role, ban, list) use Better Auth admin endpoints `/api/auth/admin/*` from the client; no extra routes.

- [ ] **Step 1: Write failing tests:** member calling any admin route → 403; approve pending → Syafiqah's `paidSen` rises; approve with `amountSen` override stores the override; approve an approved payment → 409; reject without reason → 400; recorded payment is `approved`; new collection with `copyFromId` has 19 participants with the same names and no overrides; summary of seeded past round = `{388000, 601000, 213000}`; participants CSV header row exact; `toCsv([['a,b','x"y']])` → `"a,b","x""y"`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: admin API`

---

### Task 8: Import the past round from Excel

**Files:**
- Create: `scripts/excel.ts`, `scripts/import-excel.ts`
- Test: `tests/excel.test.ts`

**Interfaces:**
- `parseFamilyDayWorkbook(wb: ExcelJS.Workbook): { participants: { name: string; totalSen: number }[]; payments: { name: string; amountSen: number; paidOn: string; formMonth: string }[] }`
  - participants from sheet `Jumlah Perlu Bayar` (columns `Nama`, `Jumlah Perlu Bayar`)
  - payments from sheet `Form Responses 1`: keep rows with `Status === 'Paid'` and `Jumlah > 0`; `paidOn` = timestamp date (KL time); `formMonth` = `Bulan` + `Tahun` mapped with Januari, Februari, Mac, April, Mei, Jun, Julai, Ogos, September, Oktober, November, Disember → `YYYY-MM`; unknown month name → throw with the row number
- `import-excel.ts <path-to-xlsx> [--dry-run]`: creates collection `Family Day 2023–2026` (`2023-07`–`2026-01`, 1000 sen, opening 30000, active); one participant per name; a participant whose `totalSen` is `13 × 1000` gets `startMonth '2025-01'`, any other total ≠ 31000 → stop with an error; each payment → `approved`, `note: 'Imported from form: <formMonth>'`, `submittedBy` = admin id; refuses to run if a collection with that name exists. Prints the summary using `summarizeCollection`; aborts (rolls back) unless it equals collected RM3,880 / expected RM6,010 / remaining RM2,130.

- [ ] **Step 1: Write failing tests** with an in-memory workbook built in the test (no real file): 2 participants, rows `Paid 10`, `Unpaid 10`, `Paid 0`, `Paid 270` with `Bulan 'Mac'` → 2 payments, `formMonth '2024-03'` for the Mac row; `Bulan 'Foo'` → throws mentioning the row.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (install `exceljs`, `tsx`). **Step 4:** Run → PASS.
- [ ] **Step 5:** `npx tsx scripts/import-excel.ts "D:\sharhan\development\family-days\Bayaran Duit Hari Keluarga.xlsx" --dry-run` → prints `19 participants, 243 payments, collected RM 3,880.00, expected RM 6,010.00, remaining RM 2,130.00`. Then run without `--dry-run` against the dev Neon branch.
- [ ] **Step 6: Commit** `feat: import past Family Day round from Excel`

---

### Task 9: Glass theme, login and app shell

**Files:**
- Create: `src/lib/api.ts`, `src/lib/auth-client.ts`, `src/lib/format.ts`, `src/components/glass/GlassCard.tsx`, `StatCard.tsx`, `StatusBadge.tsx`, `src/routes/RequireAuth.tsx`, `src/pages/Login.tsx`
- Modify: `src/index.css`, `src/layout/AppLayout.tsx`, `AppSidebar.tsx`, `AppHeader.tsx`, `src/App.tsx`
- Delete: `src/pages/AuthPages/*`, `src/layout/SidebarWidget.tsx`
- Test: `tests/format.test.ts`

**Interfaces:**
- `formatRM(sen: number): string` → `formatRM(388000) === 'RM 3,880.00'`, `formatRM(-9000) === '-RM 90.00'`; `formatMonth('2024-03') === 'Mar 2024'`.
- `api<T>(path: string, init?: RequestInit): Promise<T>` — `credentials: 'include'`; non-2xx throws `Error(body.error ?? 'Something went wrong')`.
- `authClient = createAuthClient({ plugins: [adminClient()] })` from `better-auth/react`.
- `<RequireAuth role?: 'admin'>` — no session → `/login`; wrong role → `/`.
- CSS: `.glass` utility in `index.css` (`@utility glass { … }`) and a fixed gradient body background (light: soft indigo → sky → pink; dark: slate-950 → indigo-950). Sidebar, header and cards use `.glass`.
- Sidebar items — member: Home, Pay, History. Admin adds: Admin, Receipts (with pending count), Members, Rounds, Users, Settings.
- Login page: one glass card, Email, Password, "Log in" button, error line "Wrong email or password".

- [ ] **Step 1:** Write failing `tests/format.test.ts` with the values above. Run → FAIL. Implement `format.ts`. Run → PASS.
- [ ] **Step 2:** Build the shell, login and guards.
- [ ] **Step 3:** `npm run dev`: log in as admin → lands on `/`, sidebar shows admin items; log out → `/login`; visiting `/admin` as a member → redirected to `/`. Check light and dark, and at 375 px width.
- [ ] **Step 4: Commit** `feat: glass theme, login and app shell`

---

### Task 10: Member pages

**Files:**
- Create: `src/components/glass/MonthGrid.tsx`, `FlagList.tsx`, `src/pages/member/Dashboard.tsx`, `Pay.tsx`, `History.tsx`, `Account.tsx`
- Modify: `src/App.tsx`

**Interfaces:** consumes `GET /api/me`, `GET /api/me/payments`, `POST /api/receipts/read`, `POST /api/payments`, `GET /api/receipts/:id`.

- **Home**: round picker (only if more than one); 4 `StatCard`s — Total, Paid, Left to pay, Late; progress bar; `MonthGrid` (paid green, partial amber, due red, upcoming grey, excused striped); fund card — Collected, Target. Credit shows "You paid RM 90.00 extra".
- **Pay**: pick photo/PDF (`accept="image/*,application/pdf"`, camera allowed); images resized in the browser to max 1600 px JPEG before upload; shows "Reading receipt…" then pre-fills Amount, Date, Reference; member can edit; Note optional; "Send". Success: "Sent. Waiting for approval."
- **History**: list — date, amount, status badge (Waiting / Approved / Rejected + reason), "View receipt".
- **Account** (header menu): change password via `authClient.changePassword` (spec §9: member changes the temporary password).

- [ ] **Step 1:** Build the pages.
- [ ] **Step 2:** `npm run dev`, as a member linked to a seeded participant: Home numbers equal the API values; upload a real receipt → fields pre-filled → Send → appears in History as Waiting; Home "Paid" unchanged until approved. Check at 375 px width and in dark mode.
- [ ] **Step 3: Commit** `feat: member home, pay and history pages`

---

### Task 11: Admin pages

**Files:**
- Create: `src/pages/admin/AdminHome.tsx`, `Queue.tsx`, `Participants.tsx`, `ParticipantDetail.tsx`, `RecordPayment.tsx`, `Collections.tsx`, `Users.tsx`, `Settings.tsx`
- Modify: `src/App.tsx`

**Interfaces:** consumes Task 7 routes and `authClient.admin.*` (`createUser`, `listUsers`, `setRole`, `setUserPassword`, `banUser`, `unbanUser`).

- **Admin**: Collected / Target / Left to collect; bar chart of collected per month (ApexCharts, from TailAdmin); "N receipts waiting" link.
- **Receipts**: waiting list; each shows receipt image (PDF → link), what the member typed vs. what AI read, flags as short red chips ("Wrong account", "Amount differs", "Used before", "Odd date", "Couldn't read"), or a green "Looks good"; Approve (amount editable) / Reject (reason required).
- **Members**: table — Name, Total, Paid, Left, Late; sort by any column; Export CSV. Row → detail: rules (start, end, monthly amount, excused months, adjustment + note), payments list, "Record payment".
- **Record payment**: member, amount, date, note → approved.
- **Rounds**: list; New round (name, start, end, monthly amount, carried-over balance, "Copy members from" picker); close round.
- **Users**: list; Add user (name, email, temporary password, role); reset password; block/unblock; link to a member in a round.
- **Settings**: Fund account number, Account name.

- [ ] **Step 1:** Build the pages.
- [ ] **Step 2:** `npm run dev` as admin with the imported past round: Admin shows RM 3,880.00 / RM 6,010.00 / RM 2,130.00; approve the receipt from Task 10 → the member's Paid goes up and Admin totals change; reject one with a reason → member sees it; create a user, link to "Syafiqah", log in as them → Home shows Left to pay RM 190.00; set fund account → a receipt to another account shows "Wrong account"; create a new round copying members → 19 members.
- [ ] **Step 3: Commit** `feat: admin pages`

---

### Task 12: Deploy

**Files:**
- Create: `README.md` (setup, env vars, import, deploy — short)

- [ ] **Step 1:** Ask the user to run `! npx wrangler login`. Create R2 bucket `family-days-receipts`. In Neon, create the `main` branch DB; `npx drizzle-kit migrate` against it.
- [ ] **Step 2:** `npx wrangler secret put DATABASE_URL`, `BETTER_AUTH_SECRET` (new random 32+ bytes); set `BETTER_AUTH_URL` to the workers.dev URL in `wrangler.jsonc`.
- [ ] **Step 3:** `npm test` → all PASS. `npm run deploy`.
- [ ] **Step 4:** On the live URL: `create-admin` against prod DB, log in, run the import (non-dry), Admin shows RM 3,880.00 / RM 6,010.00 / RM 2,130.00; upload one receipt from a phone; approve it.
- [ ] **Step 5:** Ask the user before creating a private GitHub repo (`gh repo create family-days --private`) and pushing; confirm `git ls-files | grep -i xlsx` is empty first.
- [ ] **Step 6: Commit** `docs: README and deploy config`
