import { useState } from "react";
import type { CollectionDto } from "../../shared/types";
import { useApi } from "./useApi";

const KEY = "admin-round";

/** Admin's rounds plus the one they are working on (remembered on this device). */
export function useRounds() {
  const q = useApi<CollectionDto[]>("/api/admin/collections");
  const [picked, setPicked] = useState<string | null>(() => localStorage.getItem(KEY));
  const list = q.data ?? [];
  const current =
    list.find((c) => c.id === picked) ?? list.find((c) => c.status === "active") ?? list[0] ?? null;
  const pick = (id: string) => {
    localStorage.setItem(KEY, id);
    setPicked(id);
  };
  return { ...q, list, current, pick };
}
