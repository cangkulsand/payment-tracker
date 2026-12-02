import Chart from "react-apexcharts";
import { Link } from "react-router";
import type { Summary } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { AdminRoundPicker } from "../../components/glass/AdminRoundPicker";
import { GlassCard, Loading, Notice, PageHeader, StatCard } from "../../components/glass/ui";
import { useTheme } from "../../context/ThemeContext";
import { formatMonth, formatRM } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { useRounds } from "../../lib/useRounds";

type SummaryRes = { summary: Summary; pendingCount: number; collectedByMonth: { month: string; sen: number }[] };

const LINKS = [
  { to: "/admin/receipts", label: "Receipts" },
  { to: "/admin/members", label: "Members" },
  { to: "/admin/record", label: "Record payment" },
  { to: "/admin/rounds", label: "Rounds" },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/settings", label: "Settings" },
];

export default function AdminHome() {
  const rounds = useRounds();
  const id = rounds.current?.id;
  const { data, error } = useApi<SummaryRes>(id ? `/api/admin/collections/${id}/summary` : null);
  const { theme } = useTheme();

  if (rounds.loading) return <Loading />;
  if (!rounds.current) {
    return (
      <GlassCard>
        <PageHeader title="Admin" />
        <p className="mb-4 text-ink-soft dark:text-mist/70">No rounds yet.</p>
        <Link to="/admin/rounds" className="btn-primary">
          Start a round
        </Link>
      </GlassCard>
    );
  }

  const s = data?.summary;
  return (
    <div className="space-y-5">
      <PageMeta title="Admin · Family Day" description="Fund overview" />
      <PageHeader
        title={rounds.current.name}
        action={<AdminRoundPicker list={rounds.list} value={id} onChange={rounds.pick} />}
      />
      <Notice>{error}</Notice>
      {s && (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Collected" value={formatRM(s.collectedSen)} tone="good" />
          <StatCard label="Target" value={formatRM(s.expectedSen)} />
          <StatCard label="Left to collect" value={formatRM(s.remainingSen)} tone={s.remainingSen > 0 ? "warn" : "plain"} />
        </div>
      )}
      {!!data?.pendingCount && (
        <Link to="/admin/receipts" className="glass flex items-center justify-between p-5 font-semibold hover:bg-white/70 dark:hover:bg-white/10">
          <span>
            {data.pendingCount} receipt{data.pendingCount > 1 ? "s" : ""} waiting
          </span>
          <span className="btn-primary py-2">Review</span>
        </Link>
      )}
      {data && data.collectedByMonth.length > 0 && (
        <GlassCard>
          <h2 className="mb-2 text-lg font-bold">Collected by month</h2>
          <Chart
            type="bar"
            height={260}
            series={[{ name: "Collected", data: data.collectedByMonth.map((m) => m.sen / 100) }]}
            options={{
              chart: { toolbar: { show: false }, background: "transparent", fontFamily: "inherit" },
              theme: { mode: theme },
              colors: ["#2bb3a3"],
              plotOptions: { bar: { borderRadius: 6, columnWidth: "55%" } },
              dataLabels: { enabled: false },
              grid: { borderColor: theme === "dark" ? "rgba(255,255,255,.08)" : "rgba(18,52,59,.08)" },
              xaxis: { categories: data.collectedByMonth.map((m) => formatMonth(m.month)) },
              yaxis: { labels: { formatter: (v) => `RM ${v}` } },
              tooltip: { y: { formatter: (v) => formatRM(Math.round((v ?? 0) * 100)) } },
            }}
          />
        </GlassCard>
      )}
      <nav className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:hidden">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className="glass-soft p-4 text-center font-semibold">
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
