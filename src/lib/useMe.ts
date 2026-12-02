import { useState } from "react";
import type { MyCollectionDto } from "../../shared/types";
import { useApi } from "./useApi";

export type Me = { user: { id: string; name: string; role: string }; collections: MyCollectionDto[] };

/** The signed-in member's rounds, with a picked round (active first by default). */
export function useMe() {
  const q = useApi<Me>("/api/me");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const list = q.data?.collections ?? [];
  const current = list.find((c) => c.collection.id === pickedId) ?? list[0] ?? null;
  return { ...q, list, current, pick: setPickedId };
}
