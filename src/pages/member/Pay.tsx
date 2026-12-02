import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { PaymentDto, ReceiptReading } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { Field, GlassCard, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { api, post } from "../../lib/api";
import { formatRM, parseRM, senToInput } from "../../lib/format";
import { shrinkImage } from "../../lib/image";
import { useMe } from "../../lib/useMe";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export default function Pay() {
  const { list, loading } = useMe();
  const active = list.filter((c) => c.collection.status === "active");
  const [roundId, setRoundId] = useState<string | null>(null);
  const round = active.find((c) => c.collection.id === roundId) ?? active[0];

  const [uploadId, setUploadId] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState<PaymentDto | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <Loading />;
  if (!round) {
    return (
      <GlassCard>
        <PageHeader title="Pay" />
        <p className="text-ink-soft dark:text-mist/70">There's no open round to pay into.</p>
      </GlassCard>
    );
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    setError("");
    setUploadId(null);
    setFileName(f.name);
    setReading(true);
    try {
      const fd = new FormData();
      fd.append("file", await shrinkImage(f));
      const r = await api<{ uploadId: string; reading: ReceiptReading | null }>("/api/receipts/read", {
        method: "POST",
        body: fd,
      });
      setUploadId(r.uploadId);
      if (r.reading?.amountSen) setAmount(senToInput(r.reading.amountSen));
      const d = r.reading?.paidAt?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      if (d) setPaidOn(d);
      if (r.reading?.referenceNo) setReference(r.reading.referenceNo);
    } catch (e) {
      setError((e as Error).message);
      setFileName("");
    } finally {
      setReading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amountSen = parseRM(amount);
    if (!uploadId) return setError("Add your receipt");
    if (!amountSen) return setError("Enter an amount");
    setBusy(true);
    setError("");
    try {
      const p = await post<PaymentDto>("/api/payments", {
        participantId: round.participantId,
        amountSen,
        paidOn,
        referenceNo: reference || undefined,
        note: note || undefined,
        uploadId,
      });
      setSent(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <GlassCard className="space-y-4">
        <PageMeta title="Sent · Family Day" description="Payment sent" />
        <h1 className="text-2xl font-bold">Sent. Waiting for approval.</h1>
        <p className="money text-3xl font-extrabold">{formatRM(sent.amountSen)}</p>
        <div className="flex flex-wrap gap-3">
          <Link to="/history" className="btn-primary">
            See history
          </Link>
          <button className="btn-ghost" onClick={() => window.location.reload()}>
            Pay again
          </button>
        </div>
      </GlassCard>
    );
  }

  return (
    <form onSubmit={submit} className="glass max-w-xl space-y-5 p-6 sm:p-8">
      <PageMeta title="Pay · Family Day" description="Send a receipt" />
      <PageHeader title="Pay" />
      {active.length > 1 && (
        <Field label="Round">
          <select className="field" value={round.collection.id} onChange={(e) => setRoundId(e.target.value)}>
            {active.map((c) => (
              <option key={c.collection.id} value={c.collection.id}>
                {c.collection.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="text-ink-soft dark:text-mist/70">
        Left to pay: <span className="money font-bold text-ink dark:text-mist">{formatRM(Math.max(0, round.balance.remainingSen))}</span>
      </p>

      <Field label="Receipt" hint="Photo, screenshot or PDF">
        <input
          className="field file:mr-3 file:rounded-full file:border-0 file:bg-lagoon file:px-4 file:py-1.5 file:font-semibold file:text-white dark:file:bg-seafoam dark:file:text-night"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => pickFile(e.target.files?.[0])}
        />
      </Field>
      {reading && <Notice tone="good">Reading receipt…</Notice>}
      {uploadId && !reading && <p className="text-sm text-ink-soft dark:text-mist/70">Added: {fileName}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (RM)">
          <input
            className="field money"
            inputMode="decimal"
            placeholder="10.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Date paid">
          <input className="field" type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
      </div>
      <Field label="Reference (optional)">
        <input className="field" value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Field label="Note (optional)">
        <input className="field" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Notice>{error}</Notice>
      <button className="btn-primary w-full sm:w-auto" disabled={busy || reading}>
        {busy ? "Sending…" : "Send"}
      </button>
    </form>
  );
}

