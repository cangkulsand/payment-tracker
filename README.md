# Family Day

Family members log in, upload bank receipts, and see what they paid and what's left.
The admin approves receipts and sets the rules for each round.

Built with Vite + React + Tailwind (from TailAdmin), Hono on Cloudflare Workers,
Neon Postgres (Drizzle), Better Auth, Cloudflare R2 (receipts) and Workers AI (reading receipts).

## Try it on your computer (no accounts needed)

```bash
npm install
npm run dev:local
```

Open http://localhost:5173 and log in as `admin@family.local` / `admin12345`.
If `Bayaran Duit Hari Keluarga.xlsx` is in this folder, the past round is loaded on first run.
Data is saved in `.local-db/` (delete the folder to start fresh). There is no AI in this mode,
so every receipt shows "Couldn't read".

## Tests

```bash
npm test
```

## Put it online (first time)

1. `npx wrangler login`
2. `npx wrangler r2 bucket create family-days-receipts`
3. Create a Neon project. Copy its connection string.
4. Create `.dev.vars` from `.dev.vars.example` with `DATABASE_URL` and a long random `BETTER_AUTH_SECRET`.
5. Create the tables: `npx drizzle-kit migrate` (reads `DATABASE_URL`, e.g. `npx dotenv -e .dev.vars -- npx drizzle-kit migrate`, or set it in your shell).
6. Make your admin account:
   `npx tsx --env-file=.dev.vars scripts/create-admin.ts --email you@example.com --name "Your Name" --password "..."`
7. Load the past round:
   `npx tsx --env-file=.dev.vars scripts/import-excel.ts "Bayaran Duit Hari Keluarga.xlsx" --admin-email you@example.com`
   (add `--dry-run` first to check the totals without saving)
8. Secrets for the live site:
   `npx wrangler secret put DATABASE_URL` and `npx wrangler secret put BETTER_AUTH_SECRET`
9. Set `BETTER_AUTH_URL` in `wrangler.jsonc` to your site address (e.g. `https://family-days.<you>.workers.dev`).
10. `npm run deploy`

The first time Workers AI uses the Llama 3.2 vision model, Cloudflare may ask you to accept its licence.
To try the AI on your computer: `CF_REMOTE=1 npm run dev` (after `wrangler login`, with `.dev.vars` filled in).

## Notes

- Money is stored in sen (RM10.00 = 1000).
- Only approved payments count.
- The spreadsheet is never committed (`*.xlsx` is in `.gitignore`).
