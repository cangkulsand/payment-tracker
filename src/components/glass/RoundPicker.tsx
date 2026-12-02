import type { MyCollectionDto } from "../../../shared/types";

export function RoundPicker({
  list,
  value,
  onChange,
}: {
  list: MyCollectionDto[];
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
        <option key={c.collection.id} value={c.collection.id}>
          {c.collection.name}
          {c.collection.status === "closed" ? " (closed)" : ""}
        </option>
      ))}
    </select>
  );
}
