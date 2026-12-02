import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { MyCollectionDto } from "../../shared/types";
import { participant, payment } from "../db/schema";
import type { AppDeps } from "../deps";
import { monthGrid, resolveRule, summarizeCollection } from "../lib/balance";
import { currentMonth } from "../lib/months";
import { loadCollectionBalances, toCollectionDto, toPaymentDto } from "../lib/queries";
import { requireUser, type AppEnv } from "../middleware";

export function meRoutes(deps: AppDeps) {
  const r = new Hono<AppEnv>();
  r.use("*", requireUser(deps.getSession));

  r.get("/", async (c) => {
    const user = c.var.user;
    const now = currentMonth(deps.now());
    const mine = await deps.db.select().from(participant).where(eq(participant.userId, user.id));
    const collections: MyCollectionDto[] = [];
    for (const p of mine) {
      const loaded = await loadCollectionBalances(deps.db, p.collectionId, now);
      if (!loaded) continue;
      const row = loaded.rows.find((x) => x.participant.id === p.id)!;
      collections.push({
        collection: toCollectionDto(loaded.collection),
        participantId: p.id,
        balance: row.balance,
        grid: monthGrid(resolveRule(loaded.collection, p), row.balance.paidSen, now),
        summary: summarizeCollection(
          loaded.collection.openingBalanceSen,
          loaded.rows.map((x) => x.balance),
        ),
      });
    }
    // Active rounds first, newest start first.
    collections.sort(
      (a, b) =>
        Number(a.collection.status !== "active") - Number(b.collection.status !== "active") ||
        b.collection.startMonth.localeCompare(a.collection.startMonth),
    );
    return c.json({ user: { id: user.id, name: user.name, role: user.role }, collections });
  });

  r.get("/payments", async (c) => {
    const collectionId = c.req.query("collectionId");
    if (!collectionId) return c.json({ error: "collectionId is required" }, 400);
    const [p] = await deps.db
      .select()
      .from(participant)
      .where(and(eq(participant.userId, c.var.user.id), eq(participant.collectionId, collectionId)));
    if (!p) return c.json([]);
    const rows = await deps.db
      .select()
      .from(payment)
      .where(eq(payment.participantId, p.id))
      .orderBy(desc(payment.paidOn), desc(payment.createdAt));
    return c.json(rows.map((x) => toPaymentDto(x, p.displayName)));
  });

  return r;
}
