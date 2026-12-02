import type { ReactNode } from "react";
import type { PaymentStatus } from "../../../shared/types";
import { cn } from "../../utils";

export function GlassCard({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("glass p-5 sm:p-6", className)}>{children}</section>;
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  tone = "plain",
}: {
  label: string;
  value: string;
  tone?: "plain" | "good" | "warn" | "bad";
}) {
  const tones = {
    plain: "",
    good: "text-seafoam",
    warn: "text-mango",
    bad: "text-hibiscus",
  };
  return (
    <div className="glass-soft p-4">
      <div className="text-sm text-ink-soft dark:text-mist/70">{label}</div>
      <div className={cn("money mt-1 text-xl font-bold", tones[tone])}>{value}</div>
    </div>
  );
}

const STATUS: Record<PaymentStatus, { label: string; cls: string }> = {
  pending: { label: "Waiting", cls: "bg-mango/20 text-[#8a5a10] dark:text-mango" },
  approved: { label: "Approved", cls: "bg-seafoam/20 text-lagoon dark:text-seafoam" },
  rejected: { label: "Rejected", cls: "bg-hibiscus/15 text-hibiscus" },
};

export function StatusBadge({ status }: { status: PaymentStatus }) {
  const s = STATUS[status];
  return <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", s.cls)}>{s.label}</span>;
}

export function Notice({ tone = "bad", children }: { tone?: "bad" | "good"; children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role={tone === "bad" ? "alert" : "status"}
      className={cn(
        "rounded-xl px-4 py-3 text-sm font-medium",
        tone === "bad" ? "bg-hibiscus/15 text-hibiscus" : "bg-seafoam/20 text-lagoon dark:text-seafoam",
      )}
    >
      {children}
    </p>
  );
}

export function Loading() {
  return <p className="py-10 text-center text-ink-soft dark:text-mist/60">Loading…</p>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft dark:text-mist/60">{hint}</span>}
    </label>
  );
}
