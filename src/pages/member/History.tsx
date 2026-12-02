import type { PaymentDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { RoundPicker } from "../../components/glass/RoundPicker";
import { GlassCard, Loading, Notice, PageHeader, StatusBadge } from "../../components/glass/ui";
import { formatDate, formatRM } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { useMe } from "../../lib/useMe";

export default function History() {
  const me = useMe();
  const id = me.current?.collection.id;
  const { data, error, loading } = useApi<PaymentDto[]>(id ? `/api/me/payments?collectionId=${id}` : null);

  if (me.loading) return <Loading />;
  return (
    <div>
      <PageMeta title="History · Family Day" description="Your payments" />
      <PageHeader title="History" action={<RoundPicker list={me.list} value={id} onChange={me.pick} />} />
      {loading && <Loading />}
      <Notice>{error ?? me.error}</Notice>
      {data && data.length === 0 && (
        <GlassCard>
          <p className="text-ink-soft dark:text-mist/70">No payments yet.</p>
        </GlassCard>
      )}
      {data && data.length > 0 && (
        <GlassCard className="p-2 sm:p-3">
          <ul className="divide-y divide-ink/10 dark:divide-white/10">
            {data.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-4">
                <div className="min-w-0 flex-1">
                  <div className="money text-lg font-bold">{formatRM(p.amountSen)}</div>
                  <div className="text-sm text-ink-soft dark:text-mist/70">
                    {formatDate(p.paidOn)}
                    {p.note ? ` · ${p.note}` : ""}
                  </div>
                  {p.status === "rejected" && p.rejectReason && (
                    <div className="mt-1 text-sm font-semibold text-hibiscus">{p.rejectReason}</div>
                  )}
                </div>
                {p.hasReceipt && (
                  <a
                    className="text-sm font-semibold text-lagoon underline-offset-4 hover:underline dark:text-seafoam"
                    href={`/api/receipts/${p.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View receipt
                  </a>
                )}
                <StatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </div>
  );
}
