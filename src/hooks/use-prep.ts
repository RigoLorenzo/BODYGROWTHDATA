"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PrepResponse } from "@/types";

/** Sotto "programs": si aggiorna con il piano quando finisce un allenamento */
export const prepKey = (kind: string) => ["programs", "prep", kind] as const;

/** Preparazione di un tipo (Hyrox), con giorni, settimana e fase; null se non c'è */
export function usePrep(kind = "hyrox") {
  return useQuery<PrepResponse | null>({
    queryKey: prepKey(kind),
    queryFn: async () => {
      const res = await fetch(`/api/prep/${kind}`);
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 60_000,
  });
}

type PrepAction = { action: "raceDate"; raceDate: string | null } | { action: "restart" } | { action: "deactivate" };

export function usePrepAction(kind = "hyrox") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: PrepAction) => {
      const res = await fetch(`/api/prep/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["programs"] }),
  });
}
