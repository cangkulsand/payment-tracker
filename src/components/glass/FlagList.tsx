import type { Flag } from "../../../shared/types";

export const FLAG_TEXT: Record<Flag, string> = {
  unreadable: "Couldn't read",
  wrong_account: "Wrong account",
  amount_mismatch: "Amount differs",
  duplicate_reference: "Used before",
  date_out_of_range: "Odd date",
};

export function FlagList({ flags }: { flags: Flag[] }) {
  if (flags.length === 0) {
    return (
      <span className="rounded-full bg-seafoam/20 px-3 py-1 text-xs font-semibold text-lagoon dark:text-seafoam">
        Looks good
      </span>
    );
  }
  return (
    <span className="flex flex-wrap gap-1.5">
      {flags.map((f) => (
        <span key={f} className="rounded-full bg-hibiscus/15 px-3 py-1 text-xs font-semibold text-hibiscus">
          {FLAG_TEXT[f]}
        </span>
      ))}
    </span>
  );
}
