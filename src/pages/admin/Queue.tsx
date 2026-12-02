import { useState } from "react";
import type { PaymentDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { FlagList } from "../../components/glass/FlagList";
import { GlassCard, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { formatDate, formatRM, parseRM, senToInput } from "../../lib/format";
import { useApi } from "../../lib/useApi";

function ReceiptPreview({ p }: { p: PaymentDto }) {
  if (!p.hasReceipt) return <div className="glass-soft p-6 text-center text-sm">No receipt</div>;
  const url = `/api/receipts/${p.id}`;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-white/50 dark:bg-white/5">
      <object data={url} className="pointer-events-none h-72 w-full object-contain" aria-label="Receipt">
        <span className="block p-6 text-center text-sm font-semibold">Open receipt</span>
      </object>
    </a>
  );
}

function Row({ label, typed, read }: { label: string; typed: string; read: string | null }) {
  const differs = read !== null && read !== typed;
  return (
    <tr>
      <th className="py-1 pr-3 text-left font-medium text-ink-soft dark:text-mist/70">{label}</th>
      <td className="money py-1 pr-3 font-semibold">{typed || "–"}</td>
      <td className={differs ? "money py-1 font-semibold text-hibiscus" : "money py-1 text-ink-soft dark:text-mist/70"}>
        {read ?? "–"}
      </td>
    </tr>
  );
}

function Item({ p, onDone }: { p: PaymentDto; onDone: () => void }) {
  const [amount, setAmount] = useState(senToInput(p.amountSen));
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const r = p.aiReading;

  async function act(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await post(`/api/admin/payments/${p.id}/${path}`, body);
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function approve() {
    const sen = parseRM(amount);
    if (!sen) return setError("Enter an amount");
    act("approve", sen === p.amountSen ? {} : { amountSen: sen });
  }

  return (
    <GlassCard className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <ReceiptPreview p={p} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{p.participantName}</h2>
          <FlagList flags={p.flags} />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-soft dark:text-mist/60">
              <th />
              <th className="pb-1 font-medium">They typed</th>
              <th className="pb-1 font-medium">AI read</th>
            </tr>
          </thead>
          <tbody>
            <Row label="Amount" typed={formatRM(p.amountSen)} read={r?.amountSen ? formatRM(r.amountSen) : null} />
            <Row label="Date" typed={formatDate(p.paidOn)} read={r?.paidAt ?? null} />
            <Row label="Reference" typed={p.referenceNo ?? ""} read={r?.referenceNo ?? null} />
            <Row label="Paid to" typed="" read={[r?.recipientName, r?.recipientAccount].filter(Boolean).join(" ") || null} />
          </tbody>
        </table>
        {p.note && <p className="text-sm">Note: {p.note}</p>}
        <Notice>{error}</Notice>
        {!rejecting ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="w-36">
              <span className="mb-1 block text-xs font-semibold">Amount (RM)</span>
              <input className="field money py-2" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <button className="btn-primary" disabled={busy} onClick={approve}>
              Approve
            </button>
            <button className="btn-ghost" disabled={busy} onClick={() => setRejecting(true)}>
              Reject
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1">
              <span className="mb-1 block text-xs font-semibold">Reason</span>
              <input
                className="field py-2"
                autoFocus
                maxLength={200}
                placeholder="e.g. Wrong account"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button className="btn-danger" disabled={busy || !reason.trim()} onClick={() => act("reject", { reason })}>
              Reject
            </button>
            <button className="btn-ghost" onClick={() => setRejecting(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </GlassCard>
  );
}

export default function Queue() {
  const { data, error, loading, reload } = useApi<PaymentDto[]>("/api/admin/payments?status=pending");
  return (
    <div className="space-y-5">
      <PageMeta title="Receipts · Family Day" description="Receipts waiting" />
      <PageHeader title="Receipts" />
      {loading && !data && <Loading />}
      <Notice>{error}</Notice>
      {data?.length === 0 && (
        <GlassCard>
          <p className="text-ink-soft dark:text-mist/70">Nothing waiting.</p>
        </GlassCard>
      )}
      {data?.map((p) => <Item key={p.id} p={p} onDone={reload} />)}
    </div>
  );
}
