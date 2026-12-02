import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { Balance, ParticipantRowDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { AdminRoundPicker } from "../../components/glass/AdminRoundPicker";
import { GlassCard, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { formatRM } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { useRounds } from "../../lib/useRounds";
import { cn } from "../../utils";

type SortKey = "name" | keyof Pick<Balance, "totalOwedSen" | "paidSen" | "remainingSen" | "arrearsSen">;
const COLS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "totalOwedSen", label: "Total" },
  { key: "paidSen", label: "Paid" },
  { key: "remainingSen", label: "Left" },
  { key: "arrearsSen", label: "Late" },
];

export default function Participants() {
  const rounds = useRounds();
  const id = rounds.current?.id;
  const { data, error, loading, reload } = useApi<ParticipantRowDto[]>(id ? `/api/admin/collections/${id}/participants` : null);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState("");

  const rows = [...(data ?? [])].sort((a, b) => {
    const d =
      sort.key === "name" ? a.displayName.localeCompare(b.displayName) : a.balance[sort.key] - b.balance[sort.key];
    return sort.desc ? -d : d;
  });

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await post(`/api/admin/collections/${id}/participants`, { displayName: newName });
      setNewName("");
      setAddError("");
      reload();
    } catch (err) {
      setAddError((err as Error).message);
    }
  }

  if (rounds.loading) return <Loading />;
  return (
    <div className="space-y-5">
      <PageMeta title="Members · Family Day" description="Members" />
      <PageHeader
        title="Members"
        action={<AdminRoundPicker list={rounds.list} value={id} onChange={rounds.pick} />}
      />
      <Notice>{error}</Notice>
      {loading && !data && <Loading />}
      {data && (
        <GlassCard className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th key={c.key} className={cn("px-3 py-2", c.key === "name" ? "text-left" : "text-right")}>
                    <button
                      className="font-semibold text-ink-soft hover:text-ink dark:text-mist/70 dark:hover:text-mist"
                      onClick={() => setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : c.key !== "name" }))}
                    >
                      {c.label}
                      {sort.key === c.key ? (sort.desc ? " ↓" : " ↑") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10 dark:divide-white/10">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                  <td className="px-3 py-3">
                    <Link to={`/admin/members/${p.id}`} className="font-semibold hover:underline">
                      {p.displayName}
                    </Link>
                    {!p.userId && <span className="ml-2 text-xs text-ink-soft dark:text-mist/60">no login</span>}
                  </td>
                  <td className="money px-3 py-3 text-right">{formatRM(p.balance.totalOwedSen)}</td>
                  <td className="money px-3 py-3 text-right">{formatRM(p.balance.paidSen)}</td>
                  <td className="money px-3 py-3 text-right font-semibold">{formatRM(p.balance.remainingSen)}</td>
                  <td className={cn("money px-3 py-3 text-right", p.balance.arrearsSen > 0 && "font-semibold text-hibiscus")}>
                    {formatRM(p.balance.arrearsSen)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}
      {id && (
        <div className="flex flex-wrap items-start gap-3">
          <form onSubmit={add} className="flex flex-1 flex-wrap gap-2">
            <input
              className="field max-w-xs py-2"
              placeholder="New member name"
              value={newName}
              maxLength={80}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button className="btn-primary py-2">Add member</button>
          </form>
          <a className="btn-ghost py-2" href={`/api/admin/collections/${id}/export/participants.csv`}>
            Export members
          </a>
          <a className="btn-ghost py-2" href={`/api/admin/collections/${id}/export/payments.csv`}>
            Export payments
          </a>
        </div>
      )}
      <Notice>{addError}</Notice>
    </div>
  );
}
