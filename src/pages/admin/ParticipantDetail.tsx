import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { ParticipantRowDto, PaymentDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { Field, GlassCard, Loading, Notice, PageHeader, StatCard, StatusBadge } from "../../components/glass/ui";
import { api, post } from "../../lib/api";
import { formatDate, formatRM, parseRM, senToInput } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { useRounds } from "../../lib/useRounds";
import { RecordForm } from "./RecordPayment";

export default function ParticipantDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const rounds = useRounds();
  const cid = rounds.current?.id;
  const list = useApi<ParticipantRowDto[]>(cid ? `/api/admin/collections/${cid}/participants` : null);
  const pays = useApi<PaymentDto[]>(`/api/admin/payments?participantId=${id}`);
  const p = list.data?.find((x) => x.id === id);

  const [form, setForm] = useState({ name: "", start: "", end: "", monthly: "", excused: "", adj: "", adjNote: "" });
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  useEffect(() => {
    if (!p) return;
    setForm({
      name: p.displayName,
      start: p.startMonth ?? "",
      end: p.endMonth ?? "",
      monthly: senToInput(p.monthlyAmountSen),
      excused: p.excusedMonths.join(", "),
      adj: p.adjustmentSen ? (p.adjustmentSen / 100).toFixed(2) : "",
      adjNote: p.adjustmentNote ?? "",
    });
  }, [p]);

  if (list.loading || rounds.loading) return <Loading />;
  if (!p) {
    return (
      <GlassCard>
        <p>Member not found in this round.</p>
        <Link to="/admin/members" className="btn-ghost mt-4">
          Back to members
        </Link>
      </GlassCard>
    );
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault();
    const adj = form.adj.trim() === "" ? 0 : Math.round(Number(form.adj.replace(/RM|,|\s/gi, "")) * 100);
    if (!Number.isFinite(adj)) return setMsg({ tone: "bad", text: "Adjustment must be a number, e.g. -5.00" });
    const monthly = form.monthly.trim() ? parseRM(form.monthly) : null;
    if (form.monthly.trim() && !monthly) return setMsg({ tone: "bad", text: "Enter a monthly amount" });
    try {
      await post(
        `/api/admin/participants/${p!.id}`,
        {
          displayName: form.name,
          startMonth: form.start || null,
          endMonth: form.end || null,
          monthlyAmountSen: monthly,
          excusedMonths: form.excused.split(/[,\s]+/).filter(Boolean),
          adjustmentSen: adj,
          adjustmentNote: form.adjNote,
        },
        "PATCH",
      );
      setMsg({ tone: "good", text: "Saved." });
      list.reload();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    }
  }

  async function remove() {
    try {
      await api(`/api/admin/participants/${p!.id}`, { method: "DELETE" });
      nav("/admin/members");
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message === "Has payments" ? "Can't remove: has payments" : (err as Error).message });
    }
  }

  const b = p.balance;
  return (
    <div className="space-y-5">
      <PageMeta title={`${p.displayName} · Family Day`} description="Member" />
      <PageHeader title={p.displayName} action={<Link to="/admin/members" className="btn-ghost py-2">Back</Link>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total" value={formatRM(b.totalOwedSen)} />
        <StatCard label="Paid" value={formatRM(b.paidSen)} tone="good" />
        <StatCard label="Left" value={formatRM(b.remainingSen)} />
        <StatCard label="Late" value={formatRM(b.arrearsSen)} tone={b.arrearsSen > 0 ? "bad" : "plain"} />
      </div>

      <form onSubmit={save} className="glass space-y-4 p-6">
        <h2 className="text-lg font-bold">Rules</h2>
        <p className="text-sm text-ink-soft dark:text-mist/70">Leave blank to use the round's settings.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <input className="field" value={form.name} onChange={set("name")} />
          </Field>
          <Field label="Monthly amount (RM)">
            <input className="field money" inputMode="decimal" value={form.monthly} onChange={set("monthly")} />
          </Field>
          <Field label="Start month">
            <input className="field" type="month" value={form.start} onChange={set("start")} />
          </Field>
          <Field label="End month">
            <input className="field" type="month" value={form.end} onChange={set("end")} />
          </Field>
          <Field label="Free months" hint="e.g. 2025-01, 2025-02">
            <input className="field" value={form.excused} onChange={set("excused")} />
          </Field>
          <Field label="Adjustment (RM)" hint="Minus for a discount, e.g. -5.00">
            <input className="field money" value={form.adj} onChange={set("adj")} />
          </Field>
          <Field label="Adjustment note">
            <input className="field" value={form.adjNote} maxLength={200} onChange={set("adjNote")} />
          </Field>
        </div>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary">Save</button>
          <button type="button" className="btn-ghost" onClick={remove}>
            Remove member
          </button>
        </div>
      </form>

      <GlassCard>
        <h2 className="mb-4 text-lg font-bold">Record payment</h2>
        <RecordForm participantId={p.id} onDone={() => (list.reload(), pays.reload())} />
      </GlassCard>

      <GlassCard className="p-2 sm:p-3">
        <h2 className="px-3 pt-3 text-lg font-bold">Payments</h2>
        <ul className="divide-y divide-ink/10 dark:divide-white/10">
          {pays.data?.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-3">
              <span className="money w-28 font-bold">{formatRM(x.amountSen)}</span>
              <span className="flex-1 text-sm text-ink-soft dark:text-mist/70">
                {formatDate(x.paidOn)}
                {x.note ? ` · ${x.note}` : ""}
              </span>
              {x.hasReceipt && (
                <a className="text-sm font-semibold text-lagoon hover:underline dark:text-seafoam" href={`/api/receipts/${x.id}`} target="_blank" rel="noreferrer">
                  Receipt
                </a>
              )}
              <StatusBadge status={x.status} />
            </li>
          ))}
          {pays.data?.length === 0 && <li className="px-3 py-3 text-ink-soft dark:text-mist/70">No payments yet.</li>}
        </ul>
      </GlassCard>
    </div>
  );
}
