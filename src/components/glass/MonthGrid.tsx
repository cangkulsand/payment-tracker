import type { GridCell, GridState } from "../../../shared/types";
import { formatMonth } from "../../lib/format";
import { cn } from "../../utils";

const STYLE: Record<GridState, string> = {
  paid: "bg-seafoam border-seafoam",
  partial: "bg-gradient-to-r from-mango from-50% to-white/40 border-mango dark:to-white/10",
  due: "bg-hibiscus/85 border-hibiscus",
  upcoming: "bg-white/50 border-ink/15 dark:bg-white/10 dark:border-white/15",
  excused: "stripes bg-white/40 border-ink/15 dark:bg-white/5 dark:border-white/15",
};

const LABEL: Record<GridState, string> = {
  paid: "Paid",
  partial: "Part paid",
  due: "Late",
  upcoming: "Coming",
  excused: "Free",
};

/** One bead per month. Beads fill oldest first as money comes in. */
export function MonthGrid({ cells }: { cells: GridCell[] }) {
  const years = new Map<string, GridCell[]>();
  for (const c of cells) {
    const y = c.month.slice(0, 4);
    years.set(y, [...(years.get(y) ?? []), c]);
  }
  const used = new Set(cells.map((c) => c.state));
  return (
    <div>
      <div className="space-y-3">
        {[...years].map(([year, list]) => (
          <div key={year} className="flex items-center gap-3">
            <span className="money w-11 shrink-0 text-sm font-semibold text-ink-soft dark:text-mist/70">{year}</span>
            <ol className="flex flex-wrap gap-1.5">
              {list.map((c) => (
                <li
                  key={c.month}
                  title={`${formatMonth(c.month)}: ${LABEL[c.state]}`}
                  aria-label={`${formatMonth(c.month)}: ${LABEL[c.state]}`}
                  className={cn("h-7 w-7 rounded-full border sm:h-8 sm:w-8", STYLE[c.state])}
                />
              ))}
            </ol>
          </div>
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-soft dark:text-mist/70">
        {(Object.keys(LABEL) as GridState[])
          .filter((s) => used.has(s))
          .map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={cn("inline-block h-3.5 w-3.5 rounded-full border", STYLE[s])} />
              {LABEL[s]}
            </li>
          ))}
      </ul>
    </div>
  );
}
