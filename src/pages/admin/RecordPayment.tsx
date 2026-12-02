import { useState, type FormEvent } from "react";
import type { ParticipantRowDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { Field, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { formatRM, parseRM } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { useRounds } from "../../lib/useRounds";

const today = () => new Date().toLocaleDateString("en-CA");

/** Cash or past payment, no receipt. Saved as approved. */
export function RecordForm({ participantId, onDone }: { participantId: string; onDone?: () => void }) {
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amountSen = parseRM(amount);
    if (!participantId) return setMsg({ tone: "bad", text: "Pick a member" });
    if (!amountSen) return setMsg({ tone: "bad", text: "Enter an amount" });
    setBusy(true);
    try {
      await post("/api/admin/payments", { participantId, amountSen, paidOn, note: note || undefined });
      setMsg({ tone: "good", text: `Recorded ${formatRM(amountSen)}.` });
      setAmount("");
      setNote("");
      onDone?.();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Amount (RM)">
          <input className="field money" inputMode="decimal" placeholder="10.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Date paid">
          <input className="field" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
        <Field label="Note">
          <input className="field" placeholder="Cash" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <button className="btn-primary" disabled={busy}>
        Record payment
      </button>
    </form>
  );
}

export default function RecordPayment() {
  const rounds = useRounds();
  const id = rounds.current?.id;
  const { data } = useApi<ParticipantRowDto[]>(id ? `/api/admin/collections/${id}/participants` : null);
  const [pid, setPid] = useState("");
  if (rounds.loading) return <Loading />;
  return (
    <div className="glass max-w-2xl space-y-5 p-6 sm:p-8">
      <PageMeta title="Record payment · Family Day" description="Record a payment" />
      <PageHeader title="Record payment" />
      <p className="text-ink-soft dark:text-mist/70">For cash or money paid without a receipt. Saved as approved.</p>
      <Field label="Member">
        <select className="field" value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">Pick a member</option>
          {data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName} (left {formatRM(p.balance.remainingSen)})
            </option>
          ))}
        </select>
      </Field>
      <RecordForm participantId={pid} />
    </div>
  );
}
