// Create the first admin account.
// Usage: npx tsx --env-file=.env.local --env-file=.dev.vars scripts/create-admin.ts --email you@example.com --name "Your Name" --password "..."
import { parseArgs } from "node:util";
import { createAdminUser, createAuth } from "../worker/auth";
import { createDb } from "../worker/db/client";

const { values } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string" }, password: { type: "string" } },
});
if (!values.email || !values.name || !values.password) {
  console.error("Need --email, --name and --password");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
const secret = process.env.BETTER_AUTH_SECRET;
if (!url || !secret) {
  console.error("Set DATABASE_URL and BETTER_AUTH_SECRET (e.g. --env-file=.dev.vars)");
  process.exit(1);
}
const { db, close } = createDb(url);
const auth = createAuth(db, {
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:5173",
});
await createAdminUser(auth, { email: values.email, name: values.name, password: values.password });
await close();
console.log(`Admin created: ${values.email}`);
