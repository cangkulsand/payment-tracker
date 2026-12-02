import type { CollectionDto } from "../../../shared/types";

export function AdminRoundPicker({
  list,
  value,
  onChange,
}: {
  list: CollectionDto[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  if (list.length < 2) return null;
  return (
    <select
      aria-label="Round"
      className="field w-auto py-2 text-sm font-semibold"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {list.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
          {c.status === "closed" ? " (closed)" : ""}
        </option>
      ))}
    </select>
  );
}
