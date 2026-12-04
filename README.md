# Family Day

Family members log in, upload bank receipts, and see what they paid and what's left.
The admin approves receipts and sets the rules for each round.

Built with Vite + React + Tailwind (from TailAdmin), Hono on Cloudflare Workers,
Neon Postgres (Drizzle, through Cloudflare Hyperdrive), Better Auth, Neon Object Storage
(bucket `uploads`, for receipts) and Workers AI (reading receipts).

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

## Neon setup

`neon.ts` declares the Neon services. `neon deploy` (or `neon checkout <branch>`) writes
`DATABASE_URL`, `DATABASE_URL_UNPOOLED` and the `AWS_*` storage keys into `.env.local`.

Copy `.dev.vars.example` to `.dev.vars` and fill it from `.env.local`
(Hyperdrive's local string = `DATABASE_URL`).

- Create the tables (uses the direct connection):
  `npx tsx --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate`
- Make your admin account:
  `npx tsx --env-file=.env.local --env-file=.dev.vars scripts/create-admin.ts --email you@example.com --name "Your Name" --password "..."`
- Load the past round (add `--dry-run` first to check the totals):
  `npx tsx --env-file=.env.local scripts/import-excel.ts "Bayaran Duit Hari Keluarga.xlsx" --admin-email you@example.com`

## Run with Neon and Workers AI on your computer

```bash
# bash; needs `npx wrangler login`
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="<DATABASE_URL>"
CF_REMOTE=1 npm run dev
```

## Put it online (first time)

1. `npx wrangler login`
2. `npx wrangler hyperdrive create family-days-db --connection-string="<DATABASE_URL of the production branch>"`
   and put the id in `wrangler.jsonc` (`hyperdrive[0].id`).
   Then turn off its query cache, or new users and payments show up late:
   `npx wrangler hyperdrive update <id> --caching-disabled true`
3. Check `AWS_ENDPOINT_URL_S3` and `AWS_REGION` in `wrangler.jsonc` match the production branch.
4. Secrets: `npx wrangler secret put BETTER_AUTH_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
5. Set `BETTER_AUTH_URL` in `wrangler.jsonc` to your site address (e.g. `https://family-days.<you>.workers.dev`).
6. `npm run deploy`

The app accepts the Llama 3.2 vision model's licence on first use.

## Notes

- Money is stored in sen (RM10.00 = 1000).
- Only approved payments count.
- The spreadsheet is never committed (`*.xlsx` is in `.gitignore`).
