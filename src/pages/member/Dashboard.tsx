import { Link } from "react-router";
import PageMeta from "../../components/common/PageMeta";
import { MonthGrid } from "../../components/glass/MonthGrid";
import { RoundPicker } from "../../components/glass/RoundPicker";
import { GlassCard, Loading, Notice, StatCard } from "../../components/glass/ui";
import { formatMonth, formatRM } from "../../lib/format";
import { useMe } from "../../lib/useMe";

export default function Dashboard() {
  const { data, error, loading, list, current, pick } = useMe();
  if (loading) return <Loading />;
  if (error) return <Notice>{error}</Notice>;
  if (!current) {
    return (
      <GlassCard>
        <h1 className="text-2xl font-bold">Hi {data?.user.name}</h1>
        <p className="mt-2 text-ink-soft dark:text-mist/70">You're not in a round yet. Ask the admin to add you.</p>
      </GlassCard>
    );
  }

  const { collection: c, balance: b, grid, summary } = current;
  const credit = b.remainingSen < 0;
  const done = b.remainingSen === 0;
  const fundPct = summary.expectedSen > 0 ? Math.min(100, (summary.collectedSen / summary.expectedSen) * 100) : 0;

  return (
    <div className="space-y-5">
      <PageMeta title="Home · Family Day" description="Your payments" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-soft dark:text-mist/70">
          {c.name} · {formatMonth(c.startMonth)} – {formatMonth(c.endMonth)}
        </p>
        <RoundPicker list={list} value={c.id} onChange={pick} />
      </div>

      <GlassCard className="p-6 sm:p-8">
        <p className="text-lg font-semibold text-ink-soft dark:text-mist/75">
          {credit ? "You paid extra" : done ? "All paid" : "Left to pay"}
        </p>
        <p className="money mt-1 text-5xl font-extrabold sm:text-6xl">
          {credit ? formatRM(-b.remainingSen) : formatRM(b.remainingSen)}
        </p>
        {b.arrearsSen > 0 && (
          <p className="mt-2 font-semibold text-hibiscus">{formatRM(b.arrearsSen)} is late</p>
        )}
        {c.status === "active" && !done && !credit && (
          <Link to="/pay" className="btn-primary mt-6">
            Pay now
          </Link>
        )}
        <div className="mt-8">
          <MonthGrid cells={grid} />
        </div>
      </GlassCard>

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Total" value={formatRM(b.totalOwedSen)} />
        <StatCard label="Paid" value={formatRM(b.paidSen)} tone="good" />
        <StatCard label="Late" value={formatRM(b.arrearsSen)} tone={b.arrearsSen > 0 ? "bad" : "plain"} />
      </div>

      <GlassCard>
        <h2 className="text-lg font-bold">Family fund</h2>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <span className="money text-2xl font-bold">{formatRM(summary.collectedSen)}</span>
          <span className="money text-ink-soft dark:text-mist/70">of {formatRM(summary.expectedSen)}</span>
        </div>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-white/60 dark:bg-white/10"
          role="progressbar"
          aria-valuenow={Math.round(fundPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Family fund collected"
        >
          <div className="h-full rounded-full bg-seafoam" style={{ width: `${fundPct}%` }} />
        </div>
      </GlassCard>
    </div>
  );
}
