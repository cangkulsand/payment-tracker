import { useState, type FormEvent } from "react";
import type { CollectionDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { Field, GlassCard, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { formatMonth, formatRM, parseRM } from "../../lib/format";
import { useRounds } from "../../lib/useRounds";

function NewRound({ list, onDone }: { list: CollectionDto[]; onDone: (c: CollectionDto) => void }) {
  const [f, setF] = useState({ name: "", start: "", end: "", monthly: "10.00", opening: "", copyFrom: list[0]?.id ?? "" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const monthly = parseRM(f.monthly);
    const opening = f.opening.trim() ? parseRM(f.opening) : 0;
    if (!monthly) return setError("Enter a monthly amount");
    if (opening === null) return setError("Enter the carried-over amount");
    try {
      const c = await post<CollectionDto>("/api/admin/collections", {
        name: f.name,
        startMonth: f.start,
        endMonth: f.end,
        monthlyAmountSen: monthly,
        openingBalanceSen: opening,
        copyFromId: f.copyFrom || undefined,
      });
      onDone(c);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={submit} className="glass space-y-4 p-6">
      <h2 className="text-lg font-bold">New round</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          <input className="field" required placeholder="Family Day 2027" value={f.name} onChange={set("name")} />
        </Field>
        <Field label="Monthly amount (RM)">
          <input className="field money" inputMode="decimal" value={f.monthly} onChange={set("monthly")} />
        </Field>
        <Field label="First month">
          <input className="field" type="month" required value={f.start} onChange={set("start")} />
        </Field>
        <Field label="Last month">
          <input className="field" type="month" required value={f.end} onChange={set("end")} />
        </Field>
        <Field label="Carried over (RM)" hint="Money left from the last round">
          <input className="field money" inputMode="decimal" placeholder="0.00" value={f.opening} onChange={set("opening")} />
        </Field>
        <Field label="Copy members from">
          <select className="field" value={f.copyFrom} onChange={set("copyFrom")}>
            <option value="">Don't copy</option>
            {list.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Notice>{error}</Notice>
      <button className="btn-primary">Start round</button>
    </form>
  );
}

export default function Collections() {
  const rounds = useRounds();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  async function setStatus(c: CollectionDto, status: "active" | "closed") {
    try {
      await post(`/api/admin/collections/${c.id}`, { status }, "PATCH");
      rounds.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (rounds.loading) return <Loading />;
  return (
    <div className="space-y-5">
      <PageMeta title="Rounds · Family Day" description="Rounds" />
      <PageHeader
        title="Rounds"
        action={!adding && <button className="btn-primary py-2" onClick={() => setAdding(true)}>New round</button>}
      />
      {adding && (
        <NewRound
          list={rounds.list}
          onDone={(c) => {
            setAdding(false);
            rounds.pick(c.id);
            rounds.reload();
          }}
        />
      )}
      <Notice>{error}</Notice>
      {rounds.list.map((c) => (
        <GlassCard key={c.id} className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">
              {c.name}
              {c.status === "closed" && <span className="ml-2 text-sm font-medium text-ink-soft dark:text-mist/60">closed</span>}
            </h2>
            <p className="text-sm text-ink-soft dark:text-mist/70">
              {formatMonth(c.startMonth)} – {formatMonth(c.endMonth)} · {formatRM(c.monthlyAmountSen)} a month
              {c.openingBalanceSen ? ` · ${formatRM(c.openingBalanceSen)} carried over` : ""}
            </p>
          </div>
          {c.id !== rounds.current?.id && (
            <button className="btn-ghost py-2" onClick={() => rounds.pick(c.id)}>
              Work on this
            </button>
          )}
          {c.status === "active" ? (
            <button className="btn-ghost py-2" onClick={() => setStatus(c, "closed")}>
              Close
            </button>
          ) : (
            <button className="btn-ghost py-2" onClick={() => setStatus(c, "active")}>
              Reopen
            </button>
          )}
        </GlassCard>
      ))}
    </div>
  );
}
